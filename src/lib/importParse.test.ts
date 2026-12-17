import { describe, expect, it } from 'vitest'
import { isPublicUrl, parseModelReply, platformOf, readPage, recipeText, youtubeDescription } from './importParse'

describe('recipe import parsing', () => {
  it('knows the platforms and refuses private addresses', () => {
    expect(platformOf(new URL('https://vm.tiktok.com/ZMabc/'))).toBe('tiktok')
    expect(platformOf(new URL('https://www.instagram.com/reel/xyz/'))).toBe('instagram')
    expect(platformOf(new URL('https://youtu.be/abc'))).toBe('youtube')
    expect(platformOf(new URL('https://www.bbcgoodfood.com/recipes/jollof'))).toBe('web')
    expect(isPublicUrl('http://localhost:3000')).toBeNull()
    expect(isPublicUrl('http://192.168.1.4/x')).toBeNull()
    expect(isPublicUrl('file:///etc/passwd')).toBeNull()
    expect(isPublicUrl('https://example.com/recipe')?.hostname).toBe('example.com')
  })

  it('reads schema.org recipes from a page', () => {
    const html = `<html><head><title>x</title><meta property="og:image" content="https://img.test/a.jpg">
      <script type="application/ld+json">{"@graph":[{"@type":"WebPage"},{"@type":"Recipe","name":"Jollof rice","recipeYield":"4","totalTime":"PT1H10M",
      "recipeIngredient":["2 cups long grain rice","400g tin chopped tomatoes"],"recipeInstructions":[{"@type":"HowToStep","text":"Fry the onions."},{"@type":"HowToStep","text":"Simmer for 30 minutes."}]}]}</script></head></html>`
    const page = readPage(html)
    expect(page.image).toBe('https://img.test/a.jpg')
    const text = recipeText(page.recipe!)
    expect(text).toContain('Title: Jollof rice')
    expect(text).toContain('Total time: 70 minutes')
    expect(text).toContain('- 2 cups long grain rice')
    expect(text).toContain('2. Simmer for 30 minutes.')
  })

  it('finds a YouTube description', () => {
    expect(youtubeDescription('..."shortDescription":"Ingredients:\\n2 onions\\nRice \\"basmati\\"","isCrawlable"...')).toBe('Ingredients:\n2 onions\nRice "basmati"')
  })

  it('keeps only valid parts of the model reply', () => {
    const r = parseModelReply(`Here you go: {"name":"Jollof","emoji":"🍛","meal":"dinner","cuisine":"Ghanaian","minutes":70,"servings":4,"kcal":650,"protein":20,
      "ingredients":[{"id":"longrice","name":"rice","qty":400},{"id":"made-up","name":"Suya pepper","qty":10,"newFood":{"aisle":"Herbs & Spices","unit":"g","packSize":100,"packPrice":2.5,"flags":["nuts","bogus"]}},{"name":"nothing","qty":0}],
      "steps":["Fry the onions.","Simmer for 30 minutes."]}`)
    expect(r.ingredients).toHaveLength(2)
    expect(r.ingredients[0]).toEqual({ id: 'longrice', name: 'rice', qty: 400 })
    expect(r.ingredients[1].id).toBeUndefined()
    expect(r.ingredients[1].newFood).toEqual({ aisle: 'Herbs & Spices', unit: 'g', packSize: 100, packPrice: 2.5, flags: ['nuts'] })
    expect(() => parseModelReply('{"error":"no recipe"}')).toThrow()
  })
})
