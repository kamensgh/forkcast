import { useMemo, useState } from "react";
import { DishImage } from "../components/DishImage";
import { INGREDIENTS } from "../data/ingredients";
import { RECIPES } from "../data/recipes";
import { Chip, Empty } from "../components/ui";
import { dietLabels, fitsPrefs } from "../lib/diet";
import { isCustomRecipe, useCustom } from "../lib/custom";
import { coverOf, cuisineById, cuisineOf, useCuisines } from "../lib/cuisine";
import { portionKcal } from "../lib/portion";
import type { MealType, Preferences, Recipe } from "../types";

const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner']
const MEAL_TITLE: Record<MealType, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' }

const LABELS = [
  "Vegan",
  "Vegetarian",
  "Gluten-free",
  "Dairy-free",
  "High protein",
];

export function DiscoverView({
  prefs,
  favourites,
  onOpen,
  onNew,
}: {
  prefs: Preferences;
  favourites: string[];
  onOpen: (id: string) => void;
  onNew: () => void;
}) {
  const custom = useCustom();
  const [mine, setMine] = useState(false);
  const [q, setQ] = useState("");
  const [meal, setMeal] = useState<MealType | "all">("all");
  const [label, setLabel] = useState<string | null>(null);
  const [quick, setQuick] = useState(false);
  const [favsOnly, setFavsOnly] = useState(false);
  const [mineOnly, setMineOnly] = useState(true);
  const [cuisine, setCuisine] = useState<string | null>(null);
  const cuisines = useCuisines();

  // Every filter except cuisine: the cuisine cards count from this.
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    // RECIPES includes the family's own recipes; `custom` changing means that list changed.
    // `cuisines` changing means recipes moved between cuisines.
    return (custom && cuisines ? RECIPES : []).filter((r) => {
      if (meal !== "all" && r.meal !== meal) return false;
      if (label && !dietLabels(r).includes(label)) return false;
      if (quick && r.minutes > 20) return false;
      if (favsOnly && !favourites.includes(r.id)) return false;
      if (mine && custom.recipes.length > 0 && !isCustomRecipe(r.id))
        return false;
      if (mineOnly && !fitsPrefs(r, prefs)) return false;
      const cName = cuisineById(cuisineOf(r))?.name.toLowerCase() ?? "";
      if (
        s &&
        !(
          r.name.toLowerCase().includes(s) ||
          r.cuisine.toLowerCase().includes(s) ||
          cName.includes(s) ||
          r.ingredients.some((ri) =>
            INGREDIENTS[ri.id]?.name.toLowerCase().includes(s),
          )
        )
      )
        return false;
      return true;
    });
  }, [
    q,
    meal,
    label,
    quick,
    favsOnly,
    mineOnly,
    mine,
    favourites,
    prefs,
    custom,
    cuisines,
  ]);
  const list = useMemo(
    () =>
      cuisine ? filtered.filter((r) => cuisineOf(r) === cuisine) : filtered,
    [filtered, cuisine],
  );
  // Recipes grouped under their cuisine, in the usual cuisine order.
  const groups = useMemo(() => {
    const by = new Map<string, Recipe[]>();
    for (const r of list) {
      const id = cuisineOf(r);
      by.set(id, [...(by.get(id) ?? []), r]);
    }
    return cuisines.list
      .filter((c) => by.has(c.id))
      .map((c) => ({ cuisine: c, recipes: by.get(c.id)! }));
  }, [list, cuisines]);
  const current = cuisine ? cuisineById(cuisine) : undefined;
  const searching = q.trim().length > 0;

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <div className="eyebrow">{list.length} recipes</div>
          <h1>Discover</h1>
        </div>
        <button className="btn btn-primary" onClick={onNew}>
          + Add recipe
        </button>
      </header>
      <input
        className="input"
        placeholder="Search recipes, cuisines or ingredients"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search recipes"
      />
      <div className="chips filter-row">
        {(["all", "breakfast", "lunch", "dinner"] as const).map((m) => (
          <Chip key={m} active={meal === m} onClick={() => setMeal(m)}>
            {m === "all" ? "All" : m[0].toUpperCase() + m.slice(1)}
          </Chip>
        ))}
      </div>
      <div className="chips filter-row">
        <Chip active={mineOnly} onClick={() => setMineOnly(!mineOnly)}>
          Fits my diet
        </Chip>
        {custom.recipes.length > 0 && (
          <Chip active={mine} onClick={() => setMine(!mine)}>
            ✏️ My recipes
          </Chip>
        )}
        <Chip active={favsOnly} onClick={() => setFavsOnly(!favsOnly)}>
          ♥ Saved
        </Chip>
        <Chip active={quick} onClick={() => setQuick(!quick)}>
          ⏱ Under 20 min
        </Chip>
        {LABELS.map((l) => (
          <Chip
            key={l}
            active={label === l}
            onClick={() => setLabel(label === l ? null : l)}
          >
            {l}
          </Chip>
        ))}
      </div>
      {current ? (
        <div className="cuisine-banner">
          <button className="link" onClick={() => setCuisine(null)}>
            ← All cuisines
          </button>
          <h2>{current.name}</h2>
          {current.blurb && <p className="fine">{current.blurb}</p>}
        </div>
      ) : (
        // The cuisines are the way in: tap one to see its recipes. While searching, only those with a match.
        groups.length > 0 && (
          <section aria-labelledby="explore-cuisine">
            <h2 id="explore-cuisine" className="section-title">
              {searching ? `Cuisines matching “${q.trim()}”` : "Explore by cuisine"}
            </h2>
            <div className="cuisine-grid">
              {groups.map(({ cuisine: c, recipes }) => {
                const cover = coverOf(c) ?? recipes[0];
                return (
                  <button
                    key={c.id}
                    className="cuisine-card"
                    onClick={() => {
                      setCuisine(c.id);
                      // Searched for the cuisine itself: show all of it, not just name matches.
                      if (c.name.toLowerCase().includes(q.trim().toLowerCase())) setQ("");
                    }}
                  >
                    <DishImage
                      recipe={recipes.includes(cover) ? cover : recipes[0]}
                      className="cuisine-photo"
                    />
                    <span className="cuisine-text">
                      <strong>{c.name}</strong>
                      <span>
                        {c.blurb ??
                          recipes
                            .slice(0, 3)
                            .map((r) => r.name)
                            .join(" · ")}
                      </span>
                      <span className="cuisine-count">
                        {recipes.length}{" "}
                        {searching ? (recipes.length === 1 ? "match" : "matches") : recipes.length === 1 ? "recipe" : "recipes"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )
      )}
      {list.length === 0 ? (
        <Empty icon="🔍" title="No recipes match">
          Try clearing a filter.
        </Empty>
      ) : (
        // Recipes show once a cuisine is picked, or as search results; otherwise just the cuisine cards above.
        (current || searching) &&
        groups.map(({ cuisine: c, recipes }) => (
          <section key={c.id} className="cuisine-group" aria-label={c.name}>
            {!current && (
              <div className="section-row cuisine-group-head">
                <h2 className="section-title">{c.name}</h2>
                <button className="link" onClick={() => setCuisine(c.id)}>
                  {recipes.length} {recipes.length === 1 ? "recipe" : "recipes"}{" "}
                  ›
                </button>
              </div>
            )}
            {MEALS.map((m) => {
              const inMeal = recipes.filter((r) => r.meal === m)
              if (!inMeal.length) return null
              return (
                <div key={m} className="meal-group">
                  <h3 className="meal-group-title">
                    {MEAL_TITLE[m]} <span>{inMeal.length}</span>
                  </h3>
                  <div className="recipe-grid">
                    {inMeal.map((r) => (
                <button
                  key={r.id}
                  className="recipe-card"
                  onClick={() => onOpen(r.id)}
                >
                  {favourites.includes(r.id) && (
                    <span className="rc-fav">♥</span>
                  )}
                  {isCustomRecipe(r.id) && (
                    <span className="mine-tag">Mine</span>
                  )}
                  <DishImage recipe={r} className="rc-emoji" />
                  <strong>{r.name}</strong>
                  <span className="fine">
                    {portionKcal(r, prefs)} kcal · {r.minutes} min
                  </span>
                </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </section>
        ))
      )}
    </div>
  );
}
