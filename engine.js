/*
 * Repair-or-Buy engine — чистые функции без DOM.
 * Работает в браузере (window.RepairEngine) и в Node (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RepairEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const USAGE = { low: 0.8, normal: 1.0, high: 1.3 };
  const USED_DROP = 0.9; // мгновенная потеря стоимости после покупки

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mid = (a, b) => (a + b) / 2;
  const byId = (arr, id) => arr.find((x) => x.id === id);

  // ---------- 1. Распознавание модели из строки ----------
  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }

  function parseModel(kb, category, text) {
    const q = norm(text);
    if (!q) return { brand: null, model: null };
    const brand = kb.brands.find((b) =>
      [b.name, ...b.aliases].some((n) => q.includes(norm(n))));
    const model = kb.models.find((m) =>
      m.category === category && q.replace(/\s/g, '').includes(norm(m.pattern).replace(/\s/g, '')) &&
      (!brand || m.brand === brand.id));
    return { brand: brand || (model ? byId(kb.brands, model.brand) : null), model: model || null };
  }

  function suggestModels(kb, category, text, limit = 6) {
    const q = norm(text).replace(/\s/g, '');
    return kb.models
      .filter((m) => m.category === category)
      .map((m) => {
        const b = byId(kb.brands, m.brand);
        const hay = norm(`${b.name} ${b.aliases.join(' ')} ${m.pattern} ${m.title}`).replace(/\s/g, '');
        return { m, hit: !q || hay.includes(q) || q.includes(norm(m.pattern).replace(/\s/g, '')) };
      })
      .filter((x) => x.hit)
      .slice(0, limit)
      .map((x) => x.m);
  }

  // ---------- 2. Возраст и остаточная стоимость ----------
  // L_eff = L_cat × k_tier ;  a_eff = age × k_usage
  function effectiveLife(cat, tier) { return cat.lifespan_years * tier.lifespan_mult; }

  // R(a) = P × max(s, d × (1 − a/L)^k)
  function residualValue(P, a, L, k, s) {
    if (a <= 0) return P;
    const base = Math.pow(Math.max(0, 1 - a / L), k);
    return P * Math.max(s, USED_DROP * base);
  }

  // Вейбулл, нормированный так, что медиана ресурса = L:  η = L / (ln2)^(1/β)
  function weibullEta(L, beta) { return L / Math.pow(Math.LN2, 1 / beta); }

  // Вероятность ещё одной ремонтопригодной поломки в ближайшие 12 мес.
  // Накопленный риск Вейбулла H(t) = (t/η)^β, m — интенсивность отказов за ресурс:
  // q(a) = 1 − exp( −m · [H(a+1) − H(a)] )
  function nextYearFailureProb(a, L, beta, m = 1) {
    const eta = weibullEta(L, beta);
    const dH = Math.pow((a + 1) / eta, beta) - Math.pow(a / eta, beta);
    return 1 - Math.exp(-m * dH);
  }

  // ---------- 3. Диагностика по симптомам ----------
  function applyVariant(fault, flags) {
    if (!fault.variant_if) return fault;
    // Условие варианта — ключи, совпадающие с флагами модели (tank_separable, inverter, nofrost)
    const cond = Object.entries(fault.variant_if).filter(([k]) => k in flags);
    if (cond.length && cond.every(([k, v]) => flags[k] === v)) {
      const { variant_if, ...rest } = fault;
      return { ...rest, ...variant_if, variant: true };
    }
    return fault;
  }

  function isSkipped(fault, flags) {
    if (!fault.skip_if) return false;
    return Object.entries(fault.skip_if).some(([k, v]) => k in flags && flags[k] === v);
  }

  // Возрастной приор: g(a) = 0.6 + 0.4·exp(−((a − peak)/(L/2))²)
  function agePrior(a, peak, L) {
    const z = (a - peak) / (L / 2);
    return 0.6 + 0.4 * Math.exp(-z * z);
  }

  function diagnose(kb, ctx) {
    const { category, symptomIds, flags, a, L } = ctx;
    const symptoms = symptomIds.map((id) => byId(kb.symptoms, id)).filter(Boolean);
    if (!symptoms.length) return [];
    const scores = [];
    for (const raw of kb.faults) {
      if (raw.category !== category || isSkipped(raw, flags)) continue;
      // Noisy-OR: P(f | S) ∝ 1 − Π(1 − w_sf)
      let notP = 1, hits = 0;
      for (const s of symptoms) {
        const w = s.faults[raw.id];
        if (w) { notP *= 1 - w; hits++; }
      }
      if (!hits) continue;
      const f = applyVariant(raw, flags);
      scores.push({ fault: f, score: (1 - notP) * agePrior(a, f.age_peak, L), hits });
    }
    const total = scores.reduce((s, x) => s + x.score, 0) || 1;
    return scores
      .map((x) => ({ ...x, p: x.score / total }))
      .sort((x, y) => y.p - x.p);
  }

  // ---------- 4. Стоимость ремонта ----------
  // c_f = part × k_parts + labor × k_region
  function faultCost(f, tier, region) {
    const pm = tier.parts_mult, lm = region.labor_mult;
    const parts = { min: f.part_min * pm, max: f.part_max * pm, mid: mid(f.part_min, f.part_max) * pm };
    const labor = { min: f.labor_min * lm, max: f.labor_max * lm, mid: mid(f.labor_min, f.labor_max) * lm };
    return { min: parts.min + labor.min, max: parts.max + labor.max, mid: parts.mid + labor.mid, parts, labor };
  }

  function categoryAvgRepair(kb, category, tier, region) {
    const fs = kb.faults.filter((f) => f.category === category && f.severity !== 'critical');
    return fs.reduce((s, f) => s + faultCost(f, tier, region).mid, 0) / fs.length;
  }

  // ---------- 5. Конструктивные флаги ----------
  // Значение флага: модель из каталога → ввод пользователя → значение по умолчанию категории.
  // Поддерживает старый формат API (tankSeparable / inverter / nofrost на верхнем уровне).
  const LEGACY = { tank_separable: 'tankSeparable', inverter: 'inverter', nofrost: 'nofrost' };
  function resolveFlags(cat, model, input) {
    const out = {};
    for (const def of cat.flags || []) {
      let v = def.default;
      const legacy = LEGACY[def.key];
      if (input.flags && typeof input.flags[def.key] === 'boolean') v = input.flags[def.key];
      else if (legacy && typeof input[legacy] === 'boolean') v = input[legacy];
      if (model && typeof model[def.key] === 'boolean') v = model[def.key];
      out[def.key] = !!v;
    }
    return out;
  }

  // ---------- 6. Главная функция: вердикт ----------
  function evaluate(kb, input) {
    const cat = byId(kb.categories, input.category);
    const region = byId(kb.regions, input.regionId) || kb.regions[0];
    const T = kb.thresholds;

    const parsed = parseModel(kb, cat.id, input.modelText);
    const model = input.modelId ? byId(kb.models, input.modelId) : parsed.model;
    const brand = (model && byId(kb.brands, model.brand)) || parsed.brand ||
      (input.brandId && byId(kb.brands, input.brandId)) || null;
    const tier = byId(kb.brand_tiers, (brand && brand.tier) || input.tierId || 'mid');

    const flags = resolveFlags(cat, model, input);

    const P = Number(input.newPrice) > 0 ? Number(input.newPrice) : (model ? model.new_price : cat.default_new_price);
    const age = clamp(Number(input.ageYears) || 0, 0, 40);
    const a = age * (USAGE[input.usage] || 1);
    const L = effectiveLife(cat, tier);

    const R = residualValue(P, a, L, cat.depreciation_k, cat.salvage_share);
    const q = nextYearFailureProb(a, L, cat.weibull_beta, cat.failure_intensity);
    const avgRepair = categoryAvgRepair(kb, cat.id, tier, region);
    const E = q * avgRepair; // ожидаемые затраты на следующую поломку за год

    const diag = diagnose(kb, { category: cat.id, symptomIds: input.symptomIds || [], flags, a, L });
    const base = {
      category: cat, brand, tier, model, region, flags,
      P, age, a, L, R, q, E, avgRepair, diagnosis: diag,
    };
    if (!diag.length) return { ...base, status: 'need_symptoms' };

    // Ожидаемая стоимость ремонта: C = fee + Σ p_f · c_f
    const likely = diag.filter((d) => d.p >= 0.12);
    const fee = cat.diagnostic_fee * region.labor_mult;
    let C = fee, Cmin = Infinity, Cmax = 0, Cparts = 0, Clabor = fee;
    for (const d of diag) {
      // Неремонтопригодная поломка (течь бака бойлера) = стоимость замены
      const c = d.fault.unrepairable ? { min: P, max: P, mid: P, replace: true } : faultCost(d.fault, tier, region);
      d.cost = c;
      C += d.p * c.mid;
      if (c.replace) Cparts += d.p * P; else { Cparts += d.p * c.parts.mid; Clabor += d.p * c.labor.mid; }
    }
    for (const d of likely) { Cmin = Math.min(Cmin, d.cost.min); Cmax = Math.max(Cmax, d.cost.max); }
    Cmin += fee; Cmax += fee;

    const burden = C + E;                // полная нагрузка ремонта
    const ratio = burden / R;            // доля от остаточной стоимости
    const ratioNew = C / P;              // доля от цены новой
    const breakEven = T.consider_max_ratio * R - E; // предельная разумная цена ремонта

    // Годовая стоимость владения
    const remainingAfterRepair = Math.max(1, L - a);
    const perYearRepair = burden / remainingAfterRepair;
    const perYearNew = (P - R * 0.3) / L; // продажа/сдача старой ≈ 30% остаточной

    // Возраст, после которого этот ремонт перестаёт окупаться
    let breakEvenAge = null;
    for (let t = 0; t <= L * 1.5; t += 0.1) {
      const tt = t * (USAGE[input.usage] || 1);
      const lhs = C + nextYearFailureProb(tt, L, cat.weibull_beta, cat.failure_intensity) * avgRepair;
      if (lhs > T.consider_max_ratio * residualValue(P, tt, L, cat.depreciation_k, cat.salvage_share)) {
        breakEvenAge = Math.round(t * 10) / 10; break;
      }
    }

    // ---------- Правила вердикта ----------
    const reasons = [];
    let verdict;
    const top = diag[0];

    if (input.underWarranty) {
      verdict = 'warranty';
      reasons.push('Техника на гарантии — ремонт за счёт продавца или производителя.');
    } else if (top.fault.unrepairable && top.p >= (T.unrepairable_min_prob ?? 0.4)) {
      verdict = 'buy';
      reasons.push(`Вероятная причина — «${top.fault.name.toLowerCase()}»: такой узел не ремонтируется, только замена техники.`);
    } else if (ratioNew >= T.new_price_hard_cap) {
      verdict = 'buy';
      reasons.push(`Ремонт стоит ${pct(ratioNew)} цены новой — это выше жёсткого порога ${pct(T.new_price_hard_cap)}.`);
    } else if (a >= L * T.end_of_life_age_share && ratioNew > T.end_of_life_repair_cap) {
      verdict = 'buy';
      reasons.push(`Ресурс выработан (${fmtYears(a)} при расчётном сроке ${fmtYears(L)}), а ремонт дороже ${pct(T.end_of_life_repair_cap)} цены новой.`);
    } else if (top.fault.eol_critical && top.p >= (T.eol_critical_min_prob ?? 0.4) && a >= (T.eol_critical_age_share ?? 0.6) * L) {
      verdict = 'buy';
      reasons.push(`Вероятна замена ключевого узла («${top.fault.name.toLowerCase()}») на технике старше ${pct(T.eol_critical_age_share ?? 0.6)} ресурса: следом обычно изнашиваются остальные узлы.`);
    } else if (ratioNew <= T.minor_repair_cap && top.fault.severity === 'minor' && a < L) {
      verdict = 'repair';
      reasons.push(`Мелкий ремонт: ${pct(ratioNew)} цены новой (≤ ${pct(T.minor_repair_cap)}) при невыработанном ресурсе — ремонт оправдан независимо от правила 50%.`);
    } else if (ratio <= T.repair_max_ratio) {
      verdict = 'repair';
      reasons.push(`Нагрузка ремонта — ${pct(ratio)} остаточной стоимости, ниже порога ${pct(T.repair_max_ratio)}.`);
    } else if (ratio <= T.consider_max_ratio) {
      verdict = 'consider';
      reasons.push(`Нагрузка ремонта — ${pct(ratio)} остаточной стоимости: в пределах правила 50%, но близко к границе.`);
    } else {
      verdict = 'buy';
      reasons.push(`Нагрузка ремонта — ${pct(ratio)} остаточной стоимости, правило 50% нарушено.`);
    }
    if (verdict !== 'warranty') {
      if (q > 0.25) reasons.push(`Вероятность новой поломки в ближайший год — ${pct(q)}; это заложено в расчёт (+${fmtRub(E)}).`);
      if (perYearRepair < perYearNew && verdict === 'buy') reasons.push(`При этом в пересчёте на год ремонт пока дешевле (${fmtRub(perYearRepair)} против ${fmtRub(perYearNew)}) — решающим стал порог от остаточной стоимости.`);
      const hidden = diag.find((d) => d !== top && d.fault.unrepairable && d.p >= 0.15);
      if (hidden) reasons.push(`С вероятностью ${pct(hidden.p)} причина — «${hidden.fault.name.toLowerCase()}», а это только замена техники; поэтому ожидаемая стоимость высокая. Сначала проверьте «${top.fault.name.toLowerCase()}».`);
      if (top.fault.variant) reasons.push(`Учтена особенность модели: ${top.fault.name.toLowerCase()}.`);
    }

    const confidence = clamp(top.p * (0.7 + 0.15 * Math.min(2, (input.symptomIds || []).length)), 0, 0.95);

    return {
      ...base, status: 'ok', verdict, reasons, confidence,
      fee, C, Cmin, Cmax, Cparts, Clabor, burden, ratio, ratioNew, breakEven, breakEvenAge,
      perYearRepair, perYearNew, remainingAfterRepair,
    };
  }

  // Ряд для графика: порог 50% от R(t) против нагрузки ремонта по возрасту
  function curve(kb, input, result, steps = 40) {
    const cat = result.category, L = result.L, k = USAGE[input.usage] || 1;
    const pts = [];
    const maxT = Math.max(L * 1.3, result.age + 2) / k;
    for (let i = 0; i <= steps; i++) {
      const t = (maxT * i) / steps, tt = t * k;
      pts.push({
        age: t,
        threshold: kb.thresholds.consider_max_ratio * residualValue(result.P, tt, L, cat.depreciation_k, cat.salvage_share),
        burden: (result.C || 0) + nextYearFailureProb(tt, L, cat.weibull_beta, cat.failure_intensity) * result.avgRepair,
      });
    }
    return pts;
  }

  // ---------- форматирование ----------
  function pct(x) { return `${Math.round(x * 100)}%`; }
  function fmtRub(x) { return `${(Math.round(x / 100) * 100).toLocaleString('ru-RU')} ₽`; }
  function fmtYears(x) {
    const v = Math.round(x * 10) / 10;
    const n = Math.floor(v), mod10 = n % 10, mod100 = n % 100;
    const w = v !== n ? 'года' : (mod10 === 1 && mod100 !== 11) ? 'год' : (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) ? 'года' : 'лет';
    return `${String(v).replace('.', ',')} ${w}`;
  }

  return {
    evaluate, diagnose, parseModel, suggestModels, curve, resolveFlags,
    residualValue, nextYearFailureProb, weibullEta, agePrior, faultCost,
    fmt: { pct, rub: fmtRub, years: fmtYears },
  };
});
