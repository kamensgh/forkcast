import { useMemo, useState } from "react";
import { INGREDIENT_LIST, INGREDIENTS } from "../data/ingredients";
import { SUPERMARKETS, cheapestOf } from "../data/supermarkets";
import {
  coverOf,
  MIX_OPTIONS,
  pickedCuisines,
  recipesIn,
  thinMeals,
  useCuisines,
} from "../lib/cuisine";
import { useCustom } from "../lib/custom";
import { DishImage } from "./DishImage";
import {
  estimateCalories,
  type Activity,
  type Sex,
  type WeightGoal,
} from "../lib/calories";
import type { Allergy, Diet, Goal, MealType, Preferences } from "../types";
import { Chip, Field, Stepper } from "./ui";
import { StoreLogo } from "./StoreLogo";

export interface SectionProps {
  prefs: Preferences;
  set: (patch: Partial<Preferences>) => void;
}

const MEAL_LABEL: Record<MealType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
};

export function HouseholdSection({ prefs, set }: SectionProps) {
  return (
    <>
      <Field label="How many people are you cooking for?">
        <Stepper
          value={prefs.household}
          onChange={(household) => set({ household })}
          min={1}
          max={8}
          format={(v) => `${v} ${v === 1 ? "person" : "people"}`}
        />
      </Field>
      <Field label="Which meals should we plan?">
        <div className="chips">
          {(Object.keys(MEAL_LABEL) as MealType[]).map((m) => (
            <Chip
              key={m}
              active={prefs.meals[m]}
              onClick={() => {
                const meals = { ...prefs.meals, [m]: !prefs.meals[m] };
                if (Object.values(meals).some(Boolean)) set({ meals });
              }}
            >
              {MEAL_LABEL[m]}
            </Chip>
          ))}
        </div>
      </Field>
    </>
  );
}

const DIETS: { id: Diet; label: string }[] = [
  { id: "none", label: "No restrictions" },
  { id: "vegetarian", label: "Vegetarian" },
  { id: "vegan", label: "Vegan" },
  { id: "pescatarian", label: "Pescatarian" },
];
const ALLERGIES: { id: Allergy; label: string }[] = [
  { id: "gluten", label: "Gluten-free" },
  { id: "dairy", label: "Dairy-free" },
  { id: "nuts", label: "Nut-free" },
  { id: "egg", label: "Egg-free" },
  { id: "fish", label: "No fish / shellfish" },
];

export function DietSection({ prefs, set }: SectionProps) {
  const [q, setQ] = useState("");
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return INGREDIENT_LIST.filter(
      (i) =>
        !i.staple &&
        !prefs.dislikes.includes(i.id) &&
        i.name.toLowerCase().includes(s),
    ).slice(0, 6);
  }, [q, prefs.dislikes]);

  return (
    <>
      <Field label="Diet">
        <div className="chips">
          {DIETS.map((d) => (
            <Chip
              key={d.id}
              active={prefs.diet === d.id}
              onClick={() => set({ diet: d.id })}
            >
              {d.label}
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="Allergies & intolerances">
        <div className="chips">
          {ALLERGIES.map((a) => (
            <Chip
              key={a.id}
              active={prefs.allergies.includes(a.id)}
              onClick={() =>
                set({
                  allergies: prefs.allergies.includes(a.id)
                    ? prefs.allergies.filter((x) => x !== a.id)
                    : [...prefs.allergies, a.id],
                })
              }
            >
              {a.label}
            </Chip>
          ))}
        </div>
      </Field>
      <Field
        label="Ingredients you don't like"
        hint="We'll leave out any recipe that uses them."
      >
        <div className="chips">
          {prefs.dislikes.map((id) => (
            <Chip
              key={id}
              active
              onClick={() =>
                set({ dislikes: prefs.dislikes.filter((x) => x !== id) })
              }
            >
              {INGREDIENTS[id]?.name ?? id} ✕
            </Chip>
          ))}
        </div>
        <input
          className="input"
          placeholder="Search e.g. mushrooms"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {matches.length > 0 && (
          <div className="suggest">
            {matches.map((i) => (
              <button
                key={i.id}
                type="button"
                onClick={() => {
                  set({ dislikes: [...prefs.dislikes, i.id] });
                  setQ("");
                }}
              >
                {i.name}
              </button>
            ))}
          </div>
        )}
      </Field>
    </>
  );
}

const CAL_PRESETS = [1500, 1800, 2000, 2200, 2500];

export function CaloriesSection({ prefs, set }: SectionProps) {
  const [calc, setCalc] = useState(false);
  const [body, setBody] = useState({
    sex: "female" as Sex,
    age: 30,
    heightCm: 168,
    weightKg: 68,
    activity: "light" as Activity,
    goal: "maintain" as WeightGoal,
  });
  const estimate = estimateCalories(body);
  return (
    <>
      <Field label="Daily calorie goal (per person)">
        <div className="chips">
          {CAL_PRESETS.map((c) => (
            <Chip
              key={c}
              active={prefs.calories === c}
              onClick={() => set({ calories: c })}
            >
              {c.toLocaleString()} kcal
            </Chip>
          ))}
        </div>
        <Stepper
          value={prefs.calories}
          onChange={(calories) => set({ calories })}
          min={1200}
          max={4000}
          step={50}
          format={(v) => `${v.toLocaleString()} kcal`}
        />
      </Field>
      <button type="button" className="link" onClick={() => setCalc(!calc)}>
        {calc ? "Hide calculator" : "Not sure? Work it out for me"}
      </button>
      {calc && (
        <div className="card calc">
          <div className="chips">
            {(["female", "male"] as Sex[]).map((s) => (
              <Chip
                key={s}
                active={body.sex === s}
                onClick={() => setBody({ ...body, sex: s })}
              >
                {s === "female" ? "Female" : "Male"}
              </Chip>
            ))}
          </div>
          <div className="calc-grid">
            <label>
              Age
              <input
                className="input"
                type="number"
                value={body.age}
                onChange={(e) =>
                  setBody({ ...body, age: +e.target.value || 0 })
                }
              />
            </label>
            <label>
              Height (cm)
              <input
                className="input"
                type="number"
                value={body.heightCm}
                onChange={(e) =>
                  setBody({ ...body, heightCm: +e.target.value || 0 })
                }
              />
            </label>
            <label>
              Weight (kg)
              <input
                className="input"
                type="number"
                value={body.weightKg}
                onChange={(e) =>
                  setBody({ ...body, weightKg: +e.target.value || 0 })
                }
              />
            </label>
          </div>
          <div className="chips">
            {(["sedentary", "light", "moderate", "active"] as Activity[]).map(
              (a) => (
                <Chip
                  key={a}
                  active={body.activity === a}
                  onClick={() => setBody({ ...body, activity: a })}
                >
                  {a[0].toUpperCase() + a.slice(1)}
                </Chip>
              ),
            )}
          </div>
          <div className="chips">
            {(["lose", "maintain", "gain"] as WeightGoal[]).map((g) => (
              <Chip
                key={g}
                active={body.goal === g}
                onClick={() => setBody({ ...body, goal: g })}
              >
                {g === "lose"
                  ? "Lose weight"
                  : g === "gain"
                    ? "Build muscle"
                    : "Maintain"}
              </Chip>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => set({ calories: estimate })}
          >
            Use {estimate.toLocaleString()} kcal / day
          </button>
          <p className="fine">
            An estimate (Mifflin–St Jeor), not medical advice.
          </p>
        </div>
      )}
    </>
  );
}

export function ShopSection({ prefs, set }: SectionProps) {
  return (
    <>
      <Field
        label="Where do you shop?"
        hint="Pick all that apply. Prices are estimated at the cheapest one, and you can compare them on your shopping list."
      >
        <div className="stores">
          {SUPERMARKETS.map((s) => {
            const on = prefs.supermarkets.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                className={`store${on ? " store-on" : ""}`}
                style={{ ["--store" as string]: s.color }}
                onClick={() => {
                  const supermarkets = on
                    ? prefs.supermarkets.filter((id) => id !== s.id)
                    : [...prefs.supermarkets, s.id];
                  if (!supermarkets.length) return; // keep at least one shop
                  set({ supermarkets, supermarket: cheapestOf(supermarkets) });
                }}
              >
                <StoreLogo store={s} size={22} />
                {s.name}
                {on && <span className="store-tick">✓</span>}
              </button>
            );
          })}
        </div>
      </Field>
      <Field label="Weekly food budget">
        <Stepper
          value={prefs.budget}
          onChange={(budget) => set({ budget })}
          min={15}
          max={300}
          step={5}
          format={(v) => `£${v}`}
        />
      </Field>
    </>
  );
}

const GOALS: { id: Goal; label: string; hint: string }[] = [
  { id: "balanced", label: "Balanced", hint: "A bit of everything" },
  { id: "budget", label: "Save money", hint: "Cheapest plan possible" },
  { id: "high-protein", label: "High protein", hint: "Fuel training" },
  { id: "low-waste", label: "Zero waste", hint: "Use up every pack" },
];

export function CookingSection({ prefs, set }: SectionProps) {
  return (
    <>
      <Field label="What matters most this week?">
        <div className="goal-grid">
          {GOALS.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`goal${prefs.goal === g.id ? " goal-on" : ""}`}
              onClick={() => set({ goal: g.id })}
            >
              <strong>{g.label}</strong>
              <span>{g.hint}</span>
            </button>
          ))}
        </div>
      </Field>
      <Field label="Longest you want to spend cooking">
        <div className="chips">
          {[30, 45, 60, 90, 999].map((m) => (
            <Chip
              key={m}
              active={prefs.maxMinutes === m}
              onClick={() => set({ maxMinutes: m })}
            >
              {m === 999
                ? "Any"
                : m === 60
                  ? "1 hr"
                  : m === 90
                    ? "1½ hr"
                    : `${m} min`}
            </Chip>
          ))}
        </div>
      </Field>
      <Field
        label="Big-pot dinners"
        hint="Cook a soup or stew once and eat it again the next day. Shopping is for the whole pot."
      >
        <div className="chips">
          {[1, 2, 3].map((n) => (
            <Chip
              key={n}
              active={(prefs.batchDays ?? 1) === n}
              onClick={() => set({ batchDays: n })}
            >
              {n === 1 ? "Cook every day" : `Cook once for ${n} days`}
            </Chip>
          ))}
        </div>
      </Field>
    </>
  );
}

/** Which cuisines the family eats (with Select all), and how Ghanaian the week is when it's a mix. */
export function CuisineSection({ prefs, set }: SectionProps) {
  const { list } = useCuisines();
  useCustom(); // the family's own recipes count toward each cuisine
  const picked = pickedCuisines(prefs);
  const shown = list.filter(
    (c) => recipesIn(c.id).length > 0 || picked.has(c.id),
  );
  const allOn = shown.every((c) => picked.has(c.id));
  // Old "Only Ghanaian / Only continental" choices become ticks; from here on the ticks decide.
  const mix =
    prefs.ghanaShare === 0 || prefs.ghanaShare === 1
      ? 0.5
      : (prefs.ghanaShare ?? 0.5);
  const save = (next: Set<string>) =>
    set({
      cuisines: shown.every((c) => next.has(c.id))
        ? undefined
        : shown.filter((c) => next.has(c.id)).map((c) => c.id),
      ghanaShare: mix,
    });
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    save(next);
  };
  const mealsOn = (Object.keys(prefs.meals) as MealType[]).filter(
    (m) => prefs.meals[m],
  );
  const thin = picked.size ? thinMeals(picked, mealsOn) : [];
  const showMix = picked.has("ghanaian") && picked.size > 1;
  return (
    <>
      <div className="field">
        <div className="cuisine-head">
          <div className="field-label">Which cuisines do you like?</div>
          <label className="select-all">
            <input
              type="checkbox"
              checked={allOn}
              onChange={() =>
                save(allOn ? new Set() : new Set(shown.map((c) => c.id)))
              }
            />
            Select all
          </label>
        </div>
        <div className="field-hint">
          Your plan only uses the cuisines you tick. Change it any week, e.g.
          skip Ghanaian when the ingredients are pricey.
        </div>
        <div className="cuisine-grid" role="group" aria-label="Cuisines">
          {shown.map((c) => {
            const on = picked.has(c.id);
            const cover = coverOf(c);
            return (
              <button
                key={c.id}
                type="button"
                className={`cuisine-card pickable${on ? " on" : ""}`}
                aria-pressed={on}
                onClick={() => toggle(c.id)}
              >
                {cover ? (
                  <DishImage recipe={cover} className="cuisine-photo" />
                ) : (
                  <span className="cuisine-photo">🍽️</span>
                )}
                <span className="cuisine-tick" aria-hidden>
                  {on ? "✓" : ""}
                </span>
                <span className="cuisine-text">
                  <strong>{c.name}</strong>
                  <span>{c.blurb ?? `${recipesIn(c.id).length} recipes`}</span>
                </span>
              </button>
            );
          })}
        </div>
        {picked.size === 0 && (
          <p className="note warn">
            Tick at least one cuisine. Until you do, we'll plan from all of
            them.
          </p>
        )}
        {thin.length > 0 && (
          <p className="note">
            {thin.map((t) => (t.count === 0 ? `no ${t.meal} recipes` : `only one ${t.meal} recipe`)).join(' and ').replace(/^./, (c) => c.toUpperCase())} in these cuisines, so
            we'll borrow {thin.map((t) => t.meal).join(' and ')} ideas from the others.
          </p>
        )}
      </div>
      {showMix && (
        <Field label="How much Ghanaian food?">
          <div
            className="style-list"
            role="radiogroup"
            aria-label="How much Ghanaian food"
          >
            {MIX_OPTIONS.map((o) => {
              const on = mix === o.share;
              return (
                <button
                  key={o.share}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`goal style${on ? " goal-on" : ""}`}
                  onClick={() => set({ ghanaShare: o.share })}
                >
                  <span className="style-bar" aria-hidden>
                    <i style={{ width: `${o.share * 100}%` }} />
                  </span>
                  <strong>{o.label}</strong>
                  <span>{o.hint}</span>
                </button>
              );
            })}
          </div>
        </Field>
      )}
    </>
  );
}
