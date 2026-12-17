import { useCallback, useEffect, useMemo, useState } from 'react'
import { FamilyCard } from './components/FamilyCard'
import { Onboarding } from './components/Onboarding'
import { ImportSheet } from './components/ImportSheet'
import { RecipeEditor } from './components/RecipeEditor'
import { fileToDataUrl, removeOwnPhoto, saveOwnPhoto } from './lib/ownPhotos'
import { RecipeSheet } from './components/RecipeSheet'
import { isCustomRecipe, useCustom } from './lib/custom'
import { listFromHash } from './lib/lists'
import { SharedListView } from './views/SharedListView'
import { dayLabel } from './lib/format'
import { SwapSheet } from './components/SwapSheet'
import { RECIPE_BY_ID } from './data/recipes'
import { SUPERMARKETS } from './data/supermarkets'
import { autoBigPots, clearBigPot, makeBigPot, potDays, removeMeal } from './lib/batch'
import { generatePlan, repairPlan, swapOptions } from './lib/planner'
import { consumeRecipe } from './lib/pantryOps'
import { shoppingList } from './lib/shopping'
import { acceptPlan, addPlan, adoptLegacyPlan, deletePlan, releaseDates, localIso, planForDate, planStatus, updatePlan, usePlans } from './lib/savedPlans'
import { clearAll, useStored } from './lib/storage'
import type { MealType, Pantry, Plan, Preferences, Recipe } from './types'
import { PlanWizard } from './components/PlanWizard'
import { PlansView } from './views/PlansView'
import { DiscoverView } from './views/DiscoverView'
import { HomeView } from './views/HomeView'
import { PantryView } from './views/PantryView'
import { PlanView } from './views/PlanView'
import { SettingsView } from './views/SettingsView'
import { ShoppingView } from './views/ShoppingView'

const DEFAULT_PREFS: Preferences = {
  name: '',
  household: 2,
  diet: 'none',
  allergies: [],
  dislikes: [],
  calories: 2000,
  supermarket: 'tesco',
  supermarkets: ['tesco'],
  ghanaShare: 0.5,
  budget: 60,
  meals: { breakfast: true, lunch: true, dinner: true },
  maxMinutes: 90,
  goal: 'balanced',
  days: 7,
}

type Tab = 'home' | 'plan' | 'shop' | 'pantry' | 'discover' | 'settings'
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: '🏠' },
  { id: 'plan', label: 'Plan', icon: '🗓️' },
  { id: 'shop', label: 'Shop', icon: '🧺' },
  { id: 'pantry', label: 'Pantry', icon: '🥫' },
  { id: 'discover', label: 'Discover', icon: '🔎' },
  { id: 'settings', label: 'Settings', icon: '⚙️' },
]

export default function App() {
  const [storedPrefs, setPrefs] = useStored<Preferences | null>('prefs', null)
  // Settings saved before multi-shop support only have one shop: treat it as the list.
  const prefs = useMemo<Preferences | null>(
    () => (storedPrefs && !storedPrefs.supermarkets?.length ? { ...storedPrefs, supermarkets: [storedPrefs.supermarket] } : storedPrefs),
    [storedPrefs],
  )
  const [planPrefs, setPlanPrefs] = useStored<string>('planPrefs', '')
  // Plans saved before there could be several (one 'plan' key) are moved into the list.
  const [legacyPlan] = useStored<Plan | null>('plan', null)
  const plans = usePlans()
  const [pantry, setPantry] = useStored<Pantry>('pantry', {})
  const [checked, setChecked] = useStored<Record<string, boolean>>('checked', {})
  const [favourites, setFavourites] = useStored<string[]>('favourites', [])
  // An invite link (#join=…) opens Settings, where the family card offers to join.
  const [tab, setTab] = useState<Tab>(() => (location.hash.startsWith('#join=') ? 'settings' : 'home'))
  const [openRecipe, setOpenRecipe] = useState<string | null>(null)
  // Which planned meal the recipe was opened from (for big pots and ticking it off as cooked).
  const [openCtx, setOpenCtx] = useState<{ planId: string; day: number; meal: MealType } | null>(null)
  const [swap, setSwap] = useState<{ day: number; meal: MealType } | null>(null)
  const [generating, setGenerating] = useState(false)
  // The Plan tab: the list of plans, one plan open to edit, or making a new one.
  const [openId, setOpenId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [editing, setEditing] = useState<Recipe | 'new' | { draft: Recipe; note: string } | null>(null)
  // "Add recipe" chooser; opened with a link when a video is shared to the installed app (?share).
  const [adding, setAdding] = useState<string | null>(() => {
    const q = new URLSearchParams(location.search)
    if (!q.has('url') && !q.has('text')) return null
    const found = [q.get('url'), q.get('text'), q.get('title')].join(' ').match(/https?:\/\/\S+/)
    history.replaceState(null, '', location.pathname + location.hash)
    return found?.[0] ?? ''
  })
  // Re-render (and re-price) when the family adds or edits their own foods and recipes.
  const custom = useCustom()
  const [joining, setJoining] = useState(() => location.hash.startsWith('#join='))
  // A shared shopping list opened from a link (#list=…).
  const [shared, setShared] = useState(() => listFromHash(location.hash))
  useEffect(() => {
    const onHash = () => setShared(listFromHash(location.hash))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])

  useEffect(() => {
    if (legacyPlan) adoptLegacyPlan()
  }, [legacyPlan])

  const [now] = useState(() => new Date())
  const today = localIso(now)
  const openEntry = plans.find((e) => e.id === openId) ?? null
  // The plan the shopping list and "Add to plan" use: the open one, else today's, else the next one coming up.
  const activeEntry = useMemo(
    () =>
      openEntry ??
      planForDate(plans, today)?.entry ??
      [...plans].filter((e) => planStatus(e.plan, today) === 'upcoming').sort((a, b) => a.plan.days[0].date.localeCompare(b.plan.days[0].date))[0] ??
      null,
    [openEntry, plans, today],
  )
  const plan = activeEntry?.plan ?? null

  const savePlanChange = useCallback((id: string, next: Plan) => setSaveError(!updatePlan(id, next)), [])

  /** New meals for everything not locked in, on the same days. */
  const regenerate = useCallback(
    (p: Preferences, id: string) => {
      const entry = plans.find((e) => e.id === id)
      if (!entry) return
      setGenerating(true)
      // Let the button state paint before the (fast, synchronous) solver runs.
      setTimeout(() => {
        savePlanChange(id, autoBigPots(generatePlan(p, pantry, { previous: entry.plan }), p))
        setPlanPrefs(JSON.stringify(p))
        setChecked({})
        setGenerating(false)
      }, 30)
    },
    [pantry, plans, savePlanChange, setPlanPrefs, setChecked],
  )

  /** Makes a new plan for the picked days and opens it. The answers become the defaults for next time. */
  const createPlan = useCallback(
    (p: Preferences, dates: string[]) => {
      setGenerating(true)
      setTimeout(() => {
        setPrefs(p)
        // The family chose to replace any of these days that were in other plans.
        releaseDates(dates)
        const id = addPlan(autoBigPots(generatePlan(p, pantry, { dates }), p))
        setSaveError(!id)
        setPlanPrefs(JSON.stringify(p))
        setChecked({})
        setOpenId(id)
        setCreating(false)
        setGenerating(false)
        setTab('plan')
      }, 30)
    },
    [pantry, setPrefs, setPlanPrefs, setChecked],
  )

  const startCreating = () => {
    setOpenId(null)
    setCreating(true)
    setTab('plan')
  }

  const summary = useMemo(
    () => (plan && prefs && custom ? shoppingList(plan, prefs.household, pantry, prefs.supermarket, prefs.calories) : null),
    [plan, prefs, pantry, custom],
  )

  // The week's total at each of the household's shops, for comparing on the shopping list.
  const shopTotals = useMemo(
    () =>
      plan && prefs && custom
        ? Object.fromEntries(prefs.supermarkets.map((id) => [id, shoppingList(plan, prefs.household, pantry, id, prefs.calories).total]))
        : {},
    [plan, prefs, pantry, custom],
  )

  // The same at every shop we know, for picking a different shop on the Shop page.
  const allShopTotals = useMemo(
    () => (plan && prefs && custom ? Object.fromEntries(SUPERMARKETS.map((s) => [s.id, shoppingList(plan, prefs.household, pantry, s.id, prefs.calories).total])) : {}),
    [plan, prefs, pantry, custom],
  )

  const swapOpts = useMemo(
    () => (swap && plan && prefs && custom ? swapOptions(plan, swap.day, swap.meal, prefs, pantry) : []),
    [swap, plan, prefs, pantry, custom],
  )

  // Plans that point at recipes removed in a library update get just those meals swapped out.
  const stale = plans.find((e) => e.plan.days.some((d) => Object.values(d.meals).some((m) => m && !RECIPE_BY_ID[m.recipeId])))
  useEffect(() => {
    if (!stale || !prefs) return
    const t = window.setTimeout(() => updatePlan(stale.id, repairPlan(stale.plan, prefs, pantry)), 0)
    return () => window.clearTimeout(t)
  }, [stale, prefs, pantry])

  if (shared) {
    return (
      <SharedListView
        list={shared}
        onLeave={() => {
          history.replaceState(null, '', location.pathname)
          setShared(null)
          setTab('shop')
        }}
      />
    )
  }

  if (!prefs && joining) {
    // A new phone opening a family invite: join first, the family's settings and plan come with it.
    return (
      <div className="app">
        <div className="view join-view">
          <div className="brand-xl">forkcast</div>
          <FamilyCard startInJoin />
          <button className="link" onClick={() => setJoining(false)}>
            Set up on my own instead
          </button>
        </div>
      </div>
    )
  }

  if (!prefs) {
    return (
      <div className="app">
        <button className="link join-link" onClick={() => setJoining(true)}>
          Joining your family? Use an invite
        </button>
        <Onboarding initial={DEFAULT_PREFS} onDone={createPlan} busy={generating} />
      </div>
    )
  }

  const setPref = (patch: Partial<Preferences>) => setPrefs({ ...prefs, ...patch })

  type Meal = Plan['days'][number]['meals'][MealType]
  const updateMeal = (planId: string, day: number, meal: MealType, fn: (m: Meal) => Meal) => {
    const target = plans.find((e) => e.id === planId)?.plan
    if (!target) return
    const days = target.days.map((d, i) => (i === day ? { ...d, meals: { ...d.meals, [meal]: fn(d.meals[meal]) } } : d))
    savePlanChange(planId, { ...target, days })
  }

  const recipe = openRecipe ? RECIPE_BY_ID[openRecipe] : null
  const ctxPlan = openCtx ? plans.find((e) => e.id === openCtx.planId)?.plan : undefined
  const ctxMeal = openCtx && ctxPlan?.days[openCtx.day]?.meals[openCtx.meal]?.recipeId === openRecipe ? ctxPlan.days[openCtx.day].meals[openCtx.meal] : undefined
  const openFrom = (planId: string, id: string, day: number, meal: MealType) => {
    setOpenRecipe(id)
    setOpenCtx({ planId, day, meal })
  }

  return (
    <div className="app">
      <div className="brand-bar">
        <span className="brand">forkcast</span>
      </div>
      <main>
        {tab === 'home' && (
          <HomeView
            plans={plans}
            prefs={prefs}
            onOpen={openFrom}
            onCreate={startCreating}
            onOpenRecipe={setOpenRecipe}
            onOpenPlan={(id) => {
              setOpenId(id)
              setCreating(false)
              setTab('plan')
            }}
          />
        )}
        {tab === 'plan' &&
          (creating ? (
            <PlanWizard
              initial={prefs}
              plans={plans}
              onEditExisting={(id) => {
                setCreating(false)
                setOpenId(id)
              }}
              onDone={createPlan}
              onCancel={() => setCreating(false)}
              busy={generating}
            />
          ) : openEntry && summary ? (
            <PlanView
              plan={openEntry.plan}
              prefs={prefs}
              summary={summary}
              draft={!!openEntry.draft}
              onOpen={(id, day, meal) => openFrom(openEntry.id, id, day, meal)}
              onSwap={(day, meal) => setSwap({ day, meal })}
              onToggleLock={(day, meal) => updateMeal(openEntry.id, day, meal, (m) => m && { ...m, locked: !m.locked || undefined })}
              onRemoveMeal={(day, meal) => savePlanChange(openEntry.id, removeMeal(openEntry.plan, day, meal))}
              onAddMeal={(day, meal) => {
                const best = swapOptions(openEntry.plan, day, meal, prefs, pantry)[0]
                if (best) updateMeal(openEntry.id, day, meal, () => ({ recipeId: best.recipe.id }))
              }}
              onRegenerate={() => regenerate(prefs, openEntry.id)}
              generating={generating}
              shopTotals={shopTotals}
              onStore={(supermarket) => setPref({ supermarket })}
              onLockAll={() =>
                savePlanChange(openEntry.id, {
                  ...openEntry.plan,
                  days: openEntry.plan.days.map((d) => ({ ...d, meals: Object.fromEntries(Object.entries(d.meals).map(([k, m]) => [k, m && { ...m, locked: true }])) })),
                })
              }
              onAccept={() => {
                const ok = acceptPlan(openEntry.id)
                setSaveError(!ok)
                if (ok) setOpenId(null)
              }}
              onBack={() => setOpenId(null)}
              onDelete={() => {
                deletePlan(openEntry.id)
                setOpenId(null)
              }}
            />
          ) : (
            <PlansView
              plans={plans}
              today={today}
              onOpen={setOpenId}
              onNew={startCreating}
            />
          ))}
        {tab === 'shop' && (
          <ShoppingView summary={summary} shopTotals={shopTotals} prefs={prefs} checked={checked} setChecked={setChecked} onStore={(supermarket) => setPref({ supermarket })} planDays={plan?.days.length ?? 7} allShopTotals={allShopTotals} onChangeShop={(supermarket) => setPref({ supermarket, supermarkets: prefs.supermarkets.includes(supermarket) ? prefs.supermarkets : [...prefs.supermarkets, supermarket] })} onBudget={(budget) => setPref({ budget })} />
        )}
        {tab === 'pantry' && (
          <PantryView
            pantry={pantry}
            setPantry={setPantry}
            prefs={prefs}
            onOpen={setOpenRecipe}
            onPlanAround={startCreating}
          />
        )}
        {tab === 'discover' && <DiscoverView prefs={prefs} favourites={favourites} onOpen={setOpenRecipe} onNew={() => setAdding('')} />}
        {tab === 'settings' && (
          <SettingsView
            prefs={prefs}
            set={setPref}
            dirty={JSON.stringify(prefs) !== planPrefs}
            onApply={() => {
              if (activeEntry) {
                regenerate(prefs, activeEntry.id)
                setOpenId(activeEntry.id)
                setTab('plan')
              } else startCreating()
            }}
            onReset={() => {
              clearAll()
              location.reload()
            }}
          />
        )}
      </main>

      <nav className="tabbar" aria-label="Main">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
            <span className="tab-icon">{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {recipe && (
        <RecipeSheet
          key={recipe.id}
          recipe={recipe}
          onClose={() => {
            setOpenRecipe(null)
            setOpenCtx(null)
          }}
          household={prefs.household}
          calories={prefs.calories}
          pantry={pantry}
          favourite={favourites.includes(recipe.id)}
          onToggleFavourite={() => setFavourites(favourites.includes(recipe.id) ? favourites.filter((f) => f !== recipe.id) : [...favourites, recipe.id])}
          plan={plan}
          onAddToPlan={(day) => activeEntry && updateMeal(activeEntry.id, day, recipe.meal, () => ({ recipeId: recipe.id, locked: true }))}
          onEdit={isCustomRecipe(recipe.id) ? () => setEditing(recipe) : undefined}
          planned={
            ctxMeal && ctxPlan
              ? {
                  ...ctxMeal,
                  pot: potDays(ctxPlan, openCtx!.day, openCtx!.meal),
                  room: ctxPlan.days.length - 1 - openCtx!.day,
                  potDay: ctxMeal.leftoverOf !== undefined ? dayLabel(ctxPlan.days[ctxMeal.leftoverOf].date, 'long') : undefined,
                }
              : undefined
          }
          onBigPot={(extra) => {
            if (!ctxPlan || !openCtx) return
            const { day, meal } = openCtx
            savePlanChange(
              openCtx.planId,
              extra > 0
                ? makeBigPot(ctxPlan, day, meal, extra)
                : clearBigPot(ctxPlan, day, meal, (d, p) => {
                    const best = swapOptions(p, d, meal, prefs, pantry)[0]
                    return best ? { recipeId: best.recipe.id } : undefined
                  }),
            )
          }}
          onCooked={(scale) => {
            consumeRecipe(recipe, scale)
            if (openCtx) updateMeal(openCtx.planId, openCtx.day, openCtx.meal, (m) => m && { ...m, cooked: true })
          }}
        />
      )}

      {adding !== null && (
        <ImportSheet
          initialUrl={adding}
          onClose={() => setAdding(null)}
          onWriteOwn={() => {
            setAdding(null)
            setEditing('new')
          }}
          onImported={async ({ draft, image, newFoods }) => {
            setAdding(null)
            if (image) {
              // Shrink the post's picture like the family's own photos.
              const blob = await (await fetch(image)).blob()
              saveOwnPhoto(draft.id, await fileToDataUrl(new File([blob], 'cover', { type: blob.type })))
            }
            setTab('discover')
            setEditing({
              draft,
              note: `Imported. Check the amounts and method, then save.${newFoods ? ` ${newFoods} ingredient${newFoods === 1 ? " wasn't" : "s weren't"} in our food list, so ${newFoods === 1 ? 'it was' : 'they were'} added as new foods with estimated prices.` : ''}`,
            })
          }}
        />
      )}

      {editing && (
        <RecipeEditor
          initial={editing === 'new' ? undefined : 'draft' in editing ? editing.draft : editing}
          draft={editing !== 'new' && 'draft' in editing}
          note={editing !== 'new' && 'draft' in editing ? editing.note : undefined}
          onClose={() => {
            if (editing !== 'new' && 'draft' in editing) removeOwnPhoto(editing.draft.id)
            setEditing(null)
          }}
          onSaved={(id) => {
            if (!id && editing !== 'new' && !('draft' in editing)) setFavourites(favourites.filter((f) => f !== editing.id))
            setEditing(null)
            setOpenRecipe(id)
          }}
        />
      )}

      {saveError && (
        <div className="toast" role="alert">
          Couldn't save: your phone's storage for Forkcast is full. Delete an old saved plan or some photos, then try again.
          <button className="link" onClick={() => setSaveError(false)}>
            OK
          </button>
        </div>
      )}

      {swap && openEntry && (
        <SwapSheet
          open
          meal={swap.meal}
          day={dayLabel(openEntry.plan.days[swap.day].date, 'long')}
          options={swapOpts}
          calories={prefs.calories}
          onClose={() => setSwap(null)}
          onPick={(recipeId) => {
            // Picking a swap is choosing that meal, so it's locked in.
            updateMeal(openEntry.id, swap.day, swap.meal, () => ({ recipeId, locked: true }))
            setSwap(null)
          }}
        />
      )}
    </div>
  )
}
