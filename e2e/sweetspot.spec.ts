/**
 * End-to-end tests of the main learner journeys, run against the
 * production build on a desktop and a phone screen (see
 * playwright.config.ts). Elements are found by their accessible names,
 * as learners and assistive technology find them.
 */

import { AxeBuilder } from '@axe-core/playwright'
import { expect, Locator, Page, test } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const sampleMDI = fileURLToPath(
    new URL('../examples/PatientData/SampleDayMDI.csv', import.meta.url))

/** opens the app and waits until it is ready */
/** number of practice scenarios built into SweetSpot */
const SCENARIOS = 10

async function open(page: Page) {
    await page.goto('/SweetSpot.html')
    await expect(page.getByRole('radio')).toHaveCount(SCENARIOS)
}

/**
 * tries a change of the loaded scenario; on phones, the changes are in a
 * sheet at the bottom of the screen, which is opened first
 */
async function tryChange(page: Page, name: string) {
    const sheet = page.getByRole('button', { name: /^Try a change/ })
    if (await sheet.isVisible() && await sheet.getAttribute('aria-expanded') === 'false') {
        await sheet.click()
    }
    await page.getByRole('button', { name, exact: true }).click()
}

/** the timeline entry whose event is of the given type */
async function timelineRow(page: Page, type: string): Promise<Locator> {
    const rows = page.locator('.timeline-row')
    for (let i = 0; i < await rows.count(); i++) {
        if (await rows.nth(i).getByLabel(/: event$/).inputValue() === type) {
            return rows.nth(i)
        }
    }
    throw new Error(`no timeline entry of type ${type}`)
}

/** uploads a CSV file given as text */
async function upload(page: Page, name: string, text: string) {
    await page.getByLabel('Upload a file').setInputFiles(
        { name, mimeType: 'text/csv', buffer: Buffer.from(text) })
}

/** the WCAG 2.2 AA problems axe finds on the page */
async function accessibilityViolations(page: Page) {
    const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    return results.violations.map((v) =>
        `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`)
}

test.describe('practice scenarios', () => {

    test('choosing a scenario and trying a change updates the results', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Taking correction doses too close together' }).check()

        const status = page.getByRole('status')
        await expect(status).toContainText('Original day: 51% in range, 33% below 3.9')
        await expect(page.getByRole('heading', { name: 'Taking correction doses too close together' }))
            .toBeVisible()

        await tryChange(page, '1 correction, then wait')
        await expect(status).toContainText('With change (1 correction, then wait): 85% in range, 0% below 3.9')

        await expect(page.locator('.threshold-note')).toContainText('below 3.5mmol/L a hypo')
        const summary = page.locator('.scenario-comparison')
        await expect(summary.getByRole('columnheader', { name: 'With change' })).toBeVisible()
        const timeLow = summary.getByRole('row', { name: /Time low/ })
        await expect(timeLow).toContainText('better')

        // time in range of both days, as bars with their percentages
        const bars = summary.locator('..').locator('.tir-day')
        await expect(bars).toHaveCount(2)
        await expect(bars.nth(0)).toContainText('Original day')
        await expect(bars.nth(1)).toContainText(/With change.*In range \(3\.9 to 10\)\s*85%/s)

        // the charts describe their content for screen readers
        await expect(page.getByRole('img', { name: /^Glucose chart in mmol\/L\. Original day/ }))
            .toBeAttached()
    })

    test('the timeline is closed for scenarios and opens on request', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Treating a hypo' }).check()
        const edit = page.getByRole('button', { name: 'Edit the day yourself' })
        await expect(edit).toHaveAttribute('aria-expanded', 'false')
        await edit.click()
        await expect(edit).toHaveAttribute('aria-expanded', 'true')
        await expect(page.getByRole('button', { name: 'Show this change' })).toBeVisible()
    })
})

test.describe('safety information', () => {

    test('the footer states the purpose, the version and how to report a problem', async ({ page }) => {
        await open(page)
        const footer = page.locator('footer')
        await expect(footer).toContainText('learning tool for people on structured diabetes education')
        await expect(footer).toContainText('it cannot tell you what dose to take')
        await expect(footer).toContainText(/SweetSpot version \d+\.\d+\.\d+/)
        await expect(footer).toContainText('To report a problem or a safety concern')
    })

    test('nothing is sent anywhere: no requests to other sites', async ({ page }) => {
        const elsewhere: string[] = []
        page.on('request', (request) => {
            const url = new URL(request.url())
            if (!['http:', 'https:'].includes(url.protocol)) return
            if (url.origin !== 'http://localhost:4173') elsewhere.push(request.url())
        })
        await open(page)
        await page.getByLabel('Upload a file').setInputFiles(sampleMDI)
        await expect(page.getByRole('status')).toContainText('Original day:')
        await page.getByRole('radio', { name: 'Treating a hypo' }).check()
        await tryChange(page, 'Too much: 60g')
        await expect(page.getByRole('status')).toContainText('With change')
        expect(elsewhere).toEqual([])
    })

    test('scenarios do not show the notice for own data', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Treating a hypo' }).check()
        await expect(page.getByRole('status')).toContainText('Original day:')
        await expect(page.locator('.ss-warning.own-data-notice')).toHaveCount(0)
    })
})

test.describe('tools for educators', () => {

    test('are hidden for learners, and shown on request or with ?educator', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Treating a hypo' }).check()
        const panel = page.getByRole('button', { name: 'For educators: make and share a scenario' })
        const settings = page.getByRole('button', { name: 'Virtual person settings' })
        await expect(panel).toBeHidden()
        await expect(settings).toBeHidden()

        const toggle = page.getByRole('button', { name: 'Show tools for educators' })
        await expect(toggle).toHaveAttribute('aria-expanded', 'false')
        await toggle.click()
        await expect(panel).toBeVisible()
        await expect(settings).toBeVisible()
        await expect(page.getByRole('button', { name: 'Hide tools for educators' }))
            .toHaveAttribute('aria-expanded', 'true')

        // remembered on this device
        await page.reload()
        await expect(page.getByRole('button', { name: 'Hide tools for educators' })).toBeVisible()

        const other = await page.context().browser()!.newPage()
        await other.goto('/SweetSpot.html?educator')
        await expect(other.getByRole('button', { name: 'Hide tools for educators' })).toBeVisible()
        await other.close()
    })
})

test.describe('quizzes', () => {

    test('a quiz gives feedback and shows the answer on the charts', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Taking correction doses too close together' }).check()
        const quiz = page.locator('.scenario-quiz')
        const check = quiz.getByRole('button', { name: 'Check my answer' })

        await check.click()
        await expect(quiz).toContainText('Error: Choose an answer')

        await quiz.getByLabel('Correct twice, at 12pm and 1pm').check()
        await check.click()
        await expect(quiz.locator('.quiz-feedback')).toContainText(/^Not quite\./)
        await expect(quiz.locator('.quiz-feedback')).toBeFocused()

        await quiz.getByLabel('Correct once and give it time to work').check()
        await check.click()
        await expect(quiz.locator('.quiz-feedback')).toContainText(/^Right\./)
        await quiz.getByRole('button', { name: 'Show this change on the charts' }).click()
        await expect(page.getByRole('status')).toContainText('With change (1 correction, then wait)')
    })
})

test.describe('views', () => {

    test('before a day is chosen, a prompt is shown instead of empty charts', async ({ page }) => {
        await open(page)
        await expect(page.locator('.results-empty')).toContainText('Choose a practice scenario')
        await expect(page.locator('canvas').first()).toBeHidden()
        await page.getByRole('radio', { name: 'Treating a hypo' }).check()
        await expect(page.getByRole('status')).toContainText('Original day:')
        await expect(page.locator('.results-empty')).toHaveCount(0)
        await expect(page.locator('canvas').first()).toBeVisible()
    })

    test('results are shown after the introduction is hidden', async ({ page }) => {
        await open(page)
        await page.getByRole('button', { name: 'Hide this introduction' }).click()
        await page.getByRole('radio', { name: 'Treating a hypo' }).check()
        await expect(page.getByRole('status')).toContainText('Original day:')
        await expect(page.locator('.result-tile')).toHaveCount(2)
    })

    test('scenarios are cards that say what you will learn, and stay radio buttons', async ({ page }) => {
        await open(page)
        const radio = page.getByRole('radio', { name: 'Drinking alcohol' })
        // the title is the name, what you will learn the description
        await expect(radio).toHaveAccessibleName('Drinking alcohol')
        await expect(radio).toHaveAccessibleDescription(/How alcohol can cause a hypo hours later/)
        // a click anywhere on the card chooses it
        await page.locator('.scenario-option', { hasText: 'Drinking alcohol' }).locator('.scenario-goal').click()
        await expect(radio).toBeChecked()
        await expect(page.locator('.scenario-option.selected')).toHaveCount(1)
        await expect(page.getByRole('status')).toContainText('Original day: 25% in range')
    })

    test('the main result is shown as tiles, and the change on the charts is marked', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Taking correction doses too close together' }).check()
        const tiles = page.locator('.result-tile')
        await expect(tiles).toHaveCount(2)
        await expect(tiles.first().locator('.visually-hidden')).toHaveText('Time in range: 51%.')
        // (on phones the changes are in the sheet, which is closed)
        const change = page.locator('#whatifList button', { hasText: '1 correction, then wait' })
        await expect(change).toHaveAttribute('aria-pressed', 'false')
        // the lines of the charts have other names than the changes
        await expect(page.getByRole('button', { name: 'Line: Original day' })).toHaveCount(1)

        await tryChange(page, '1 correction, then wait')
        await expect(page.getByRole('status')).toContainText('With change (1 correction')
        await expect(tiles.first().locator('.visually-hidden'))
            .toHaveText('Time in range: 51% on the original day, 85% with the change.')
        await expect(tiles.first().locator('.tile-numbers')).toHaveText(/51%\s*→\s*85%/)
        await expect(tiles.nth(1).locator('.visually-hidden'))
            .toHaveText('Time low: 33% on the original day, 0% with the change.')
        await expect(change).toHaveAttribute('aria-pressed', 'true')
        await expect(page.locator('.whatif-showing')).toHaveCount(1)
        await expect(page.locator('#whatifList button', { hasText: '2 corrections' }))
            .toHaveAttribute('aria-pressed', 'false')

        // the summary: a bar for each day, and words where nothing changed
        await expect(page.locator('.tir-day')).toHaveCount(2)
        await expect(page.locator('table.scenario-comparison')).toContainText('no change')
    })

    test('warnings are marked as warnings, tips are not', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Drinking alcohol' }).check()
        await expect(page.getByRole('status')).toContainText('Original day:')
        await expect(page.locator('.model-note')).toHaveClass(/ss-warning/)
        await expect(page.locator('.results-caution')).toHaveClass(/ss-warning/)
        await expect(page.locator('.ss-intro')).not.toHaveClass(/ss-warning/)
        // a note that is not about what cannot be shown stays a note
        await page.getByRole('radio', { name: 'High-fat meals, like pizza' }).check()
        await expect(page.locator('.model-note')).not.toHaveClass(/ss-warning/)
    })

    test('the note on the simulation is whole on computers, and opens on phones', async ({ page, isMobile }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Drinking alcohol' }).check()
        const rest = page.locator('.model-note .note-rest')
        const more = page.getByRole('button', { name: 'Read more' })
        await expect(page.locator('.model-note')).toContainText('cannot show what alcohol does to your liver')
        if (!isMobile) {
            await expect(rest).toBeVisible()
            await expect(more).toHaveCount(0)
            return
        }
        await expect(rest).toBeHidden()
        await expect(more).toHaveAttribute('aria-expanded', 'false')
        await more.click()
        await expect(rest).toBeVisible()
        await expect(rest).toContainText('Do not use these charts to decide')
        await expect(page.getByRole('button', { name: 'Read less' })).toHaveAttribute('aria-expanded', 'true')
    })
})

test.describe('pictures and help', () => {

    test('insulin and food have their pictures in the legend and the timeline', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Taking correction doses too close together' }).check()
        await expect(page.getByRole('status')).toContainText('Original day:')
        const legend = page.locator('.chart-legend').nth(1)
        const symbol = async (name: string) => decodeURIComponent((await legend
            .getByRole('button', { name, exact: true }).locator('img').getAttribute('src'))!)
        const syringe = await symbol('Marks: Quick-acting insulin')
        const food = await symbol('Marks: Meal')
        const background = await symbol('Marks: Background injection')
        expect(syringe).toContain('<svg')
        expect(food).not.toEqual(syringe)
        // round for quick-acting, square for background: not only colour
        expect(syringe).toContain('<circle')
        expect(background).toContain('<rect')

        // after a change, the original day has white marks
        await tryChange(page, '1 correction, then wait')
        await expect(page.getByRole('status')).toContainText('With change')
        expect(await symbol('Marks: Original quick-acting insulin')).toContain('fill="#ffffff"')

        // the same pictures in the timeline
        const edit = page.getByRole('button', { name: 'Edit the day yourself' })
        if (await edit.getAttribute('aria-expanded') === 'false') {
            await edit.click()
        }
        const picture = async (type: string) => (await timelineRow(page, type)).getByLabel(/: event$/)
            .evaluate((select) => decodeURIComponent(getComputedStyle(select).backgroundImage))
        expect(await picture('bolus')).toContain('<svg')
        expect(await picture('carbs')).not.toEqual(await picture('bolus'))
    })

    test('each chart and the summary say how to read them', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Treating a hypo' }).check()
        await expect(page.getByRole('status')).toContainText('Original day:')
        const help = page.locator('.chart-help')
        await expect(help).toHaveCount(3)
        await expect(help.nth(0).locator('summary')).toHaveText('How to read this chart')
        await expect(help.nth(2).locator('summary')).toHaveText('How to read this summary')
        // closed at first; opened with a keyboard
        await expect(help.nth(1).locator('.chart-help-text')).toBeHidden()
        await help.nth(1).locator('summary').focus()
        await page.keyboard.press('Enter')
        await expect(help.nth(1)).toContainText('A knife and fork is food. The number is the grams of carbs.')
        await expect(help.nth(1)).toContainText('A syringe in a red circle is a dose of quick-acting insulin.')
        await help.nth(0).locator('summary').click()
        await expect(help.nth(0)).toContainText('The green band is the target range')
        await help.nth(2).locator('summary').click()
        await expect(help.nth(2)).toContainText('Time in range is the part of the day')
        expect(await accessibilityViolations(page)).toEqual([])
    })

    test('the tour goes through the page on a practice scenario', async ({ page }) => {
        await open(page)
        const start = page.getByRole('button', { name: 'Take the tour' })
        await start.focus()
        await page.keyboard.press('Enter')
        const tour = page.getByRole('dialog')
        await expect(tour).toContainText('Tour, part 1 of 11')
        await expect(tour.getByRole('heading')).toHaveText('Welcome to SweetSpot')
        // read out with the name of the panel, when focus moves into it
        await expect(tour).toHaveAccessibleDescription(/on a practice scenario/)
        // the page can still be used: the tour does not trap the keyboard
        await expect(tour).toHaveAttribute('aria-modal', 'false')
        const next = tour.getByRole('button', { name: 'Next' })
        await expect(next).toBeFocused()
        await expect(tour.getByRole('button', { name: 'Back' })).toBeDisabled()
        // its scenario is open from the start
        const scenario = page.getByRole('radio', { name: 'Taking correction doses too close together' })
        await expect(scenario).toBeChecked()
        await expect(page.getByRole('status')).toContainText('Original day: 51% in range')

        await page.keyboard.press('Enter')
        await expect(tour.getByRole('heading')).toHaveText('Choose a practice scenario')
        await expect(page.locator('[data-tour-target]')).toContainText('Taking correction doses too close together')
        await expect(page.locator('[data-tour-target]')).toHaveCount(1)

        // a section that was folded away is opened when the tour gets to it
        await page.getByRole('button', { name: 'Insulin and food' }).click()
        const titles = ['Read the story', 'The main result', 'The glucose chart',
            'The insulin and food chart']
        for (const title of titles) {
            await next.click()
            await expect(tour.getByRole('heading')).toHaveText(title)
            await expect(page.locator('[data-tour-target]')).toHaveCount(1)
        }
        await expect(page.locator('[data-tour-target]')).toContainText('Insulin and food')
        await expect(page.getByRole('button', { name: 'Insulin and food' })).toHaveAttribute('aria-expanded', 'true')
        // (once the section has unfolded)
        await expect.poll(() => accessibilityViolations(page)).toEqual([])

        // a change is tried, so that there are two days to compare
        await next.click()
        await expect(tour.getByRole('heading')).toHaveText('Try a change')
        await expect(page.getByRole('status')).toContainText('With change (1 correction, then wait)')
        await next.click()
        await expect(tour.getByRole('heading')).toHaveText('Compare the two days')
        await expect(page.locator('[data-tour-target] .result-tile')).toHaveCount(2)
        // the part of a step is below the panel or above it, not under it
        // (once the page has scrolled to it)
        await expect.poll(async () => {
            const panel = (await tour.boundingBox())!
            const target = (await page.locator('[data-tour-target]').boundingBox())!
            return target.y >= panel.y + panel.height - 1 || target.y + target.height <= panel.y + 1
        }).toBe(true)
        await tour.getByRole('button', { name: 'Back' }).click()
        await expect(tour.getByRole('heading')).toHaveText('Try a change')
        for (const title of ['Compare the two days', 'The day summary',
            'Check what you learned', 'One thing to remember']) {
            await next.or(tour.getByRole('button', { name: 'Finish' })).click()
            await expect(tour.getByRole('heading')).toHaveText(title)
        }
        await expect(tour).toContainText('It cannot tell you what dose to take')
        await expect(page.locator('[data-tour-target]')).toHaveCount(0)
        await tour.getByRole('button', { name: 'Finish' }).click()
        await expect(tour).toHaveCount(0)
        await expect(start).toBeFocused()
        // the scenario stays open, without the change of the tour
        await expect(scenario).toBeChecked()
        await expect(page.getByRole('status')).toContainText('Original day: 51% in range')
        await expect(page.getByRole('status')).not.toContainText('With change')
        await expect(page.locator('body')).not.toHaveClass(/has-tour/)
    })

    test('the tour uses its own scenario, and gives back the day that was open', async ({ page }) => {
        await open(page)
        // a scenario that the simulation cannot show, with a change tried
        await page.getByRole('radio', { name: 'Drinking alcohol' }).check()
        await expect(page.getByRole('status')).toContainText('Original day:')
        await tryChange(page, 'Half the usual dose for the beer')
        await expect(page.getByRole('status')).toContainText('With change (Half the usual dose for the beer)')
        const before = (await page.getByRole('status').first().textContent())!.trim()

        await page.getByRole('button', { name: 'Take the tour' }).click()
        const tour = page.getByRole('dialog')
        const next = tour.getByRole('button', { name: 'Next' })
        await expect(page.getByRole('radio', { name: 'Taking correction doses too close together' })).toBeChecked()
        for (let part = 0; part < 7; part++) {
            await next.click()
        }
        await expect(tour.getByRole('heading')).toHaveText('Compare the two days')
        // never a correction dose after alcohol, shown as an improvement
        await expect(page.getByRole('status')).toContainText('With change (1 correction, then wait)')
        await expect(page.getByText('More time in range here does not mean')).toHaveCount(0)

        // Escape elsewhere on the page keeps its meaning there
        await page.getByRole('radio', { name: 'Treating a hypo' }).focus()
        await page.keyboard.press('Escape')
        await expect(tour).toBeVisible()
        await next.focus()
        await page.keyboard.press('Escape')
        await expect(tour).toHaveCount(0)
        await expect(page.locator('[data-tour-target]')).toHaveCount(0)

        // the day is back, with its change
        await expect(page.getByRole('radio', { name: 'Drinking alcohol' })).toBeChecked()
        await expect(page.getByRole('status').first()).toHaveText(before)
        await expect(page.locator('.results-caution')).toBeVisible()
    })

    test('the tour gives back a day of own data', async ({ page }) => {
        await open(page)
        await page.getByLabel('Upload a file').setInputFiles(sampleMDI)
        await expect(page.getByText('Using SampleDayMDI.csv (SweetSpot CSV file)')).toBeVisible()
        await expect(page.getByRole('status')).toContainText('Original day:')
        const before = (await page.getByRole('status').first().textContent())!.trim()
        await expect(page.locator('.ss-warning.own-data-notice')).toBeVisible()

        await page.getByRole('button', { name: 'Take the tour' }).click()
        const tour = page.getByRole('dialog')
        // the tour is not about the learner's own day
        await expect(page.locator('.ss-warning.own-data-notice')).toHaveCount(0)
        for (let part = 0; part < 9; part++) {
            await tour.getByRole('button', { name: 'Next' }).click()
            // every part of the tour has its part of the page
            await expect(page.locator('[data-tour-target]')).toHaveCount(1)
        }
        await tour.getByRole('button', { name: 'End the tour' }).click()
        await expect(page.locator('.ss-warning.own-data-notice')).toBeVisible()
        await expect(page.getByRole('radio', { name: 'Taking correction doses too close together' })).not.toBeChecked()
        await expect(page.getByRole('status').first()).toHaveText(before)
        await expect(page.getByText('Using SampleDayMDI.csv (SweetSpot CSV file)')).toBeVisible()
    })
})

/** a mark on the insulin and food chart, as drawn (see ChartMarks) */
type Mark = { kind: string, filled: boolean, time: number, amount: number, x: number, y: number, ready: boolean }

/** the marks drawn on the insulin and food chart, and the size of its canvas */
async function drawnMarks(page: Page) {
    const canvas = page.locator('.insulin-food-chart canvas')
    await expect(canvas).toHaveAttribute('data-marks', /kind/)
    const marks: Mark[] = JSON.parse((await canvas.getAttribute('data-marks'))!)
    const box = (await canvas.boundingBox())!
    return { marks, width: box.width, height: box.height }
}

/** half the size of a mark, in pixels */
const HALF_MARK = 12

/** whether two marks touch */
function touching(a: Mark, b: Mark) {
    return Math.abs(a.x - b.x) < 2 * HALF_MARK && Math.abs(a.y - b.y) < 2 * HALF_MARK
}

/** checks what must hold for all marks on the chart */
function checkMarks({ marks, width, height }: { marks: Mark[], width: number, height: number }, what: string) {
    expect(marks.length, what).toBeGreaterThan(0)
    for (const mark of marks) {
        // drawn, and whole
        expect(mark.ready, `${what}: picture of ${mark.kind}`).toBe(true)
        expect(mark.x - HALF_MARK, `${what}: ${mark.kind} at the left`).toBeGreaterThanOrEqual(0)
        expect(mark.x + HALF_MARK, `${what}: ${mark.kind} at the right`).toBeLessThanOrEqual(width)
        expect(mark.y - HALF_MARK, `${what}: ${mark.kind} at the top`).toBeGreaterThanOrEqual(0)
        expect(mark.y + HALF_MARK, `${what}: ${mark.kind} at the bottom`).toBeLessThanOrEqual(height)
    }
    for (const a of marks) {
        for (const b of marks) {
            // at their time: later is further right, the same time is the same place
            if (a.time < b.time) {
                expect(a.x, `${what}: ${a.kind} before ${b.kind}`).toBeLessThanOrEqual(b.x)
            }
            if (a.time === b.time) {
                expect(Math.abs(a.x - b.x), `${what}: ${a.kind} and ${b.kind} at the same time`).toBeLessThanOrEqual(1)
            }
            // food, doses and background insulin never cover each other
            if (a.kind !== b.kind) {
                expect(touching(a, b), `${what}: ${a.kind} (${a.amount}) on ${b.kind} (${b.amount})`).toBe(false)
            }
        }
    }
}

test.describe('marks on the insulin and food chart', () => {

    test('are at their time, whole and not on each other, in every scenario', async ({ page }) => {
        await open(page)
        const names = await page.locator('.scenario-option .scenario-text > :first-child').allTextContents()
        expect(names.length).toBe(SCENARIOS)
        for (const name of names) {
            await page.getByRole('radio', { name: name.trim() }).check()
            await expect(page.getByRole('status')).toContainText('Original day:')
            const day = await drawnMarks(page)
            checkMarks(day, name.trim())
            expect(day.marks.every((mark) => mark.filled), name).toBe(true)
        }
    })

    test('show a dose that is moved at its new time, next to the original', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'When to take your mealtime insulin' }).check()
        await expect(page.getByRole('status')).toContainText('Original day:')
        for (const change of ['15 minutes before eating', '30 minutes after eating', '1 hour after eating']) {
            await tryChange(page, change)
            await expect(page.getByRole('status')).toContainText(`With change (${change})`)
            await expect(page.locator('.insulin-food-chart canvas')).toHaveAttribute('data-marks', /"filled":false/)
            const day = await drawnMarks(page)
            checkMarks(day, change)
            const dose = (filled: boolean) => day.marks.find((m) => m.kind === 'bolus' && m.filled === filled)!
            const meal = day.marks.find((m) => m.kind === 'carbs' && m.filled)!
            // the original dose is with the meal
            expect(dose(false).time).toBe(meal.time)
            expect(dose(false).x).toBe(meal.x)
            // the changed dose is on its side of the meal, as far as its time says
            const minutes = (dose(true).time - meal.time) / 60000
            expect(minutes).toBe(change.startsWith('15') ? -15 : change.startsWith('30') ? 30 : 60)
            expect(Math.sign(dose(true).x - meal.x)).toBe(Math.sign(minutes))
        }
    })

    test('are really drawn: the picture of a meal and of a dose at the same time', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'When to take your mealtime insulin' }).check()
        await expect(page.getByRole('status')).toContainText('Original day:')
        const { marks } = await drawnMarks(page)
        const colours: Record<string, number[]> = { carbs: [0, 49, 96], bolus: [202, 9, 40], longacting: [30, 120, 70] }
        for (const kind of Object.keys(colours)) {
            const mark = marks.find((m) => m.kind === kind)!
            // a point of the mark beside its drawing has the colour of its kind
            const pixel = await page.locator('.insulin-food-chart canvas').evaluate((canvas: HTMLCanvasElement, at) => {
                const ratio = canvas.width / canvas.clientWidth
                const data = canvas.getContext('2d')!.getImageData(
                    Math.round((at.x - 8.5) * ratio), Math.round(at.y * ratio), 1, 1).data
                return [data[0], data[1], data[2]]
            }, mark)
            for (let i = 0; i < 3; i++) {
                expect(Math.abs(pixel[i] - colours[kind][i]), `${kind}: ${pixel}`).toBeLessThan(40)
            }
        }
    })

    test('stay whole on a day that starts with a meal and a dose', async ({ page }) => {
        await open(page)
        await upload(page, 'day.csv', [
            'time,type,value',
            '2026-03-02T08:00,carbs,60',
            '2026-03-02T08:00,bolus,6',
            '2026-03-02T12:30,carbs,50',
            '2026-03-02T12:30,bolus,5',
            '2026-03-02T22:00,longacting,16',
            '2026-03-02T22:00,carbs,15',
        ].join('\n'))
        await expect(page.getByRole('status')).toContainText('Original day:')
        const day = await drawnMarks(page)
        expect(day.marks.length).toBe(6)
        checkMarks(day, 'own day')
    })
})

test.describe('alcohol and illness', () => {

    test('alcohol: the simulation says what it cannot show, and the quiz is from the course', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Drinking alcohol' }).check()
        const status = page.getByRole('status')
        await expect(status).toContainText('Original day:')

        // the note comes before the changes, in a box
        const note = page.locator('.model-note')
        await expect(note).toContainText('About this simulation:')
        await expect(note).toContainText('cannot show what alcohol does to your liver')
        // only the changes for the first rise: none with the full usual dose
        await tryChange(page, '1 to 2 units for the beer')
        await expect(status).toContainText('With change (1 to 2 units for the beer)')
        await tryChange(page, 'Half the usual dose for the beer')
        await expect(status).toContainText('With change (Half the usual dose for the beer)')
        await expect(page.getByRole('button', { name: /full|6 units/i })).toHaveCount(0)

        // more time in range must not be read as safer: a warning, and no verdict
        await expect(status).toContainText('75% in range')
        await expect(page.locator('.results-caution'))
            .toContainText('More time in range here does not mean a choice is safer')
        const table = page.locator('table.scenario-comparison')
        await expect(table).toContainText('Time in range')
        await expect(table).not.toContainText(/better|worse/)
        // other scenarios still say it
        await page.getByRole('radio', { name: 'When to take your mealtime insulin' }).check()
        await tryChange(page, '30 minutes after eating')
        await expect(page.locator('table.scenario-comparison')).toContainText(/better|worse/)
        await expect(page.locator('.results-caution')).toHaveCount(0)
        await page.getByRole('radio', { name: 'Drinking alcohol' }).check()
        await expect(status).toContainText('Original day: 25% in range')

        const quiz = page.locator('.scenario-quiz')
        await expect(quiz.locator('.quiz-basis')).toContainText('The simulation cannot show this')
        await quiz.getByLabel(/^Take a correction dose/).check()
        await quiz.getByRole('button', { name: 'Check my answer' }).click()
        await expect(quiz.locator('.quiz-feedback')).toContainText('Do not take a correction dose after drinking alcohol')
        // an answer from the course has no change to show on the charts
        await expect(quiz.locator('.quiz-feedback button')).toHaveCount(0)
    })

    test('illness: insulin works less well, so the usual doses leave glucose high', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Being unwell (minor illness)' }).check()
        const status = page.getByRole('status')
        await expect(status).toContainText('Original day: 5% in range')
        await expect(page.locator('.model-note')).toContainText('In this scenario, insulin works about 60% as well as usual.')
        await expect(page.locator('.model-note')).toContainText('cannot show ketones')

        await tryChange(page, '20% more, with corrections')
        await expect(status).toContainText('With change (20% more, with corrections): 50% in range, 0% below 3.9')

        const quiz = page.locator('.scenario-quiz')
        await quiz.getByLabel(/^Check your blood ketones/).check()
        await quiz.getByRole('button', { name: 'Check my answer' }).click()
        await expect(quiz.locator('.quiz-feedback')).toContainText(/^Right\./)
    })

    test('illness: a copy made by an educator keeps the person who is unwell', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Being unwell (minor illness)' }).check()
        await page.getByRole('button', { name: 'Show tools for educators' }).click()
        await page.getByRole('button', { name: 'For educators: make and share a scenario' }).click()
        await page.getByRole('button', { name: 'Start from this day' }).click()
        await page.getByLabel('Title').fill('Cold at work')
        // the setting is shown to the educator, and learners are told even without a note
        await expect(page.getByLabel('How well insulin works, in % (optional)')).toHaveValue('60')
        await page.getByLabel('Note on the simulation (optional)').fill('')
        await page.getByRole('button', { name: 'Try it out' }).click()
        await expect(page.locator('.model-note')).toHaveText(
            /^About this simulation:\s+In this scenario, insulin works about 60% as well as usual\.\s*$/)
        await expect(page.getByRole('radio', { name: /Cold at work \(shared scenario\)/ })).toBeChecked()
        // still the same day: glucose stays high with the usual doses
        await expect(page.locator('p.visually-hidden[role=status]')).toContainText('Original day: 5% in range')
        await expect(page.locator('.scenario-quiz .quiz-basis')).toBeVisible()
    })

    test('illness: exercise is refused, not simulated with a well person', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Being unwell (minor illness)' }).check()
        await expect(page.getByRole('status')).toContainText('Original day: 5% in range')
        const edit = page.getByRole('button', { name: 'Edit the day yourself' })
        if (await edit.getAttribute('aria-expanded') === 'false') {
            await edit.click()
        }
        const bolus = await timelineRow(page, 'bolus')
        await bolus.getByLabel(/: event$/).selectOption('exercise')
        await bolus.getByLabel(/: amount$/).fill('30')
        await page.getByRole('button', { name: 'Show this change' }).click()
        await expect(page.getByRole('alert').filter({ hasText: 'cannot show exercise' }))
            .toContainText('Remove the exercise to see results')
        // no results are shown with it
        await expect(page.locator('.results-headline')).toHaveCount(0)
        await page.getByRole('button', { name: 'Undo all changes' }).click()
        await expect(page.getByRole('status')).toContainText('Original day: 5% in range')
    })

    test('a question from the course can be removed by an educator', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Drinking alcohol' }).check()
        await page.getByRole('button', { name: 'Show tools for educators' }).click()
        await page.getByRole('button', { name: 'For educators: make and share a scenario' }).click()
        await page.getByRole('button', { name: 'Start from this day' }).click()
        await expect(page.getByLabel('The simulation cannot show the main effect', { exact: false })).toBeChecked()
        await page.getByRole('button', { name: 'Remove this question' }).click()
        await expect(page.getByLabel('Question', { exact: true })).toHaveValue('')
        await page.getByLabel('Title').fill('A night out')
        await page.getByRole('button', { name: 'Try it out' }).click()
        await expect(page.getByRole('radio', { name: /A night out \(shared scenario\)/ })).toBeChecked()
        await expect(page.locator('.scenario-quiz')).toHaveCount(0)
        await expect(page.locator('.results-caution')).toBeVisible()
    })
})

test.describe('background insulin and carb counting', () => {

    test('a missed background dose: the day starts the night before and glucose drifts up', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'A missed background insulin dose' }).check()
        const status = page.getByRole('status')
        await expect(status).toContainText('Original day: 34% in range')
        // the period shown starts at the bedtime check of the evening before
        await expect(page.locator('.ss-hint').filter({ hasText: 'Showing' }))
            .toContainText(/Showing 10pm on \w+ \d+ \w+ to 4am/)
        await expect(page.locator('.model-note')).toContainText('cannot show ketones')

        // the injection missing from the timeline is missing from the chart
        const day = await drawnMarks(page)
        expect(day.marks.filter((mark) => mark.kind === 'longacting').length).toBe(1)
        await tryChange(page, 'The usual background dose')
        await expect(status).toContainText('With change (The usual background dose): 97% in range')
        const changed = await drawnMarks(page)
        expect(changed.marks.filter((mark) => mark.kind === 'longacting').length).toBe(3)
        checkMarks(changed, 'the usual background dose')
        // no change takes the dose late
        await expect(page.getByRole('button', { name: /^Taken late/ })).toHaveCount(0)

        const quiz = page.locator('.scenario-quiz')
        await quiz.getByLabel(/^Your usual background dose/).check()
        await quiz.getByRole('button', { name: 'Check my answer' }).click()
        await expect(quiz.locator('.quiz-feedback')).toContainText(/^Right\./)
    })

    test('a missed background dose: moving the next injection does not bring the missed dose back', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'A missed background insulin dose' }).check()
        const status = page.getByRole('status')
        await expect(status).toContainText('Original day: 34% in range')
        const edit = page.getByRole('button', { name: 'Edit the day yourself' })
        if (await edit.getAttribute('aria-expanded') === 'false') {
            await edit.click()
        }
        // tonight's injection, 15 minutes earlier: the night before stays without it
        const injection = await timelineRow(page, 'longacting')
        const time = injection.getByLabel(/: time$/)
        await time.fill((await time.inputValue()).replace('T22:00', 'T21:45'))
        await page.getByRole('button', { name: 'Show this change' }).click()
        await expect(status).toContainText(/With change[^:]*: 3\d% in range, 0% below 3\.9/)
    })

    test('too much background insulin: a hypo when lunch is missed', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Too much background insulin' }).check()
        const status = page.getByRole('status')
        await expect(status).toContainText('Original day: 92% in range, 4% below 3.9')
        await expect(page.locator('.model-note')).toContainText('too many for this virtual person')
        await tryChange(page, 'Less background insulin')
        await expect(status).toContainText('With change (Less background insulin): 100% in range, 0% below 3.9')
        // eating lunch instead leaves the night low
        await tryChange(page, 'Lunch as usual')
        await expect(status).toContainText('With change (Lunch as usual): 98% in range, 2% below 3.9')
        // the hypo of the original day is treated twice, 15 minutes apart
        await tryChange(page, 'Less background insulin')
        const day = await drawnMarks(page)
        expect(day.marks.filter((mark) => mark.kind === 'carbs' && mark.amount === 15 && !mark.filled).length).toBe(2)
    })

    test('misjudging the carbs: counting low leaves glucose high all afternoon', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Misjudging the carbs in a meal' }).check()
        const status = page.getByRole('status')
        await expect(status).toContainText('Original day: 63% in range')
        await tryChange(page, 'The right count: 8 units')
        await expect(status).toContainText('With change (The right count: 8 units): 93% in range, 0% below 3.9')
        // the same meal every time, only the dose differs
        const marks = (await drawnMarks(page)).marks
        expect(marks.filter((mark) => mark.kind === 'carbs' && mark.amount === 80).length).toBe(2)
        // counting too high is a hypo before dinner, which is treated first
        await tryChange(page, 'Counted too high: 12 units')
        await expect(status).toContainText(/With change \(Counted too high: 12 units\): \d+% in range, [1-9]\d*% below 3\.9/)
        const treated = (await drawnMarks(page)).marks.filter((mark) => mark.kind === 'carbs' && mark.filled)
        expect(treated.map((mark) => mark.amount)).toEqual([60, 80, 15, 20, 60])
        const quiz = page.locator('.scenario-quiz')
        await quiz.getByLabel(/^4 units, as you counted/).check()
        await quiz.getByRole('button', { name: 'Check my answer' }).click()
        await expect(quiz.locator('.quiz-feedback')).toContainText('until about 6pm')
    })
})

test.describe('educators', () => {

    /** writes a scenario from the hypo scenario, with a new title */
    async function writeScenario(page: Page) {
        await open(page)
        await page.getByRole('radio', { name: 'Treating a hypo' }).check()
        await page.getByRole('button', { name: 'Show tools for educators' }).click()
        await page.getByRole('button', { name: 'For educators: make and share a scenario' }).click()
        await page.getByRole('button', { name: 'Start from this day' }).click()
        await page.getByLabel('Title').fill('Hypo after a long walk')
    }

    test('a scenario is tried out and shared as a link', async ({ page, browser }) => {
        await writeScenario(page)
        await page.getByRole('button', { name: 'Try it out' }).click()
        const shared = page.getByRole('radio', { name: /Hypo after a long walk \(shared scenario\)/ })
        await expect(shared).toBeChecked()
        const choices = page.getByRole('group', { name: 'Practice scenario' }).getByRole('radio')
        await expect(choices).toHaveCount(SCENARIOS + 1)
        // trying it out again replaces it rather than adding another
        await page.getByRole('button', { name: 'Try it out' }).click()
        await expect(choices).toHaveCount(SCENARIOS + 1)

        await page.getByRole('button', { name: 'Copy a link' }).click()
        const link = await page.getByLabel('Link to the scenario').inputValue()
        expect(link).toMatch(/SweetSpot\.html#scenario=[A-Za-z0-9_-]+$/)
        expect(link).not.toMatch(/2026|\d{4}-\d{2}-\d{2}/)

        // someone else opens the link
        const other = await browser.newPage()
        await other.goto(link)
        await expect(other.getByRole('radio', { name: /Hypo after a long walk/ })).toBeChecked()
        await expect(other.getByRole('status')).toContainText('Original day:')
        await expect(other.locator('.scenario-quiz')).toContainText('What should you do next?')
        await other.close()
    })

    test('a scenario is saved as a file and opened again', async ({ page, browserName }, testInfo) => {
        await writeScenario(page)
        const download = page.waitForEvent('download')
        await page.getByRole('button', { name: 'Save as a file' }).click()
        const file = await download
        expect(file.suggestedFilename()).toBe('sweetspot-scenario-hypo-after-a-long-walk.json')
        const path = testInfo.outputPath(file.suggestedFilename())
        await file.saveAs(path)

        await page.reload()
        await expect(page.getByRole('radio')).toHaveCount(SCENARIOS)
        await page.getByLabel('Upload a file').setInputFiles(path)
        await expect(page.getByRole('radio', { name: /Hypo after a long walk/ })).toBeChecked()
        await expect(page.getByRole('status')).toContainText('Original day:')
    })

    test('a damaged link gives a clear message', async ({ page }) => {
        await page.goto('/SweetSpot.html#scenario=bm90IGpzb24')
        await expect(page.getByRole('alert')).toContainText(
            'We could not open the scenario in this link. The link to this scenario is damaged')
    })

    test('the educator panel has no WCAG 2.2 AA problems', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await writeScenario(page)
        await page.evaluate(() => window.scrollTo(0, 0))
        expect(await accessibilityViolations(page)).toEqual([])
    })

    test('the printed summary shows the scenario and results, not the controls', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Treating a hypo' }).check()
        await tryChange(page, 'Too much: 60g')
        await expect(page.getByRole('status')).toContainText('With change')
        await page.emulateMedia({ media: 'print' })
        await expect(page.getByRole('heading', { name: 'Treating a hypo' })).toBeVisible()
        await expect(page.locator('.scenario-whatifs')).toBeVisible()
        await expect(page.locator('.tir-days')).toBeVisible()
        await expect(page.getByRole('heading', { name: 'Glucose levels' })).toBeVisible()
        for (const hidden of ['.scenario-choice', '.lt1-csv-input', '.scenario-quiz',
            '.whatif-toggle', '.ss-intro']) {
            await expect(page.locator(hidden)).toBeHidden()
        }
        await expect(page.getByRole('button', { name: 'Print a summary' })).toBeHidden()
    })
})

test.describe('first visit and phones', () => {

    test('the introduction can be hidden, and stays hidden', async ({ page }) => {
        await open(page)
        const intro = page.getByRole('region', { name: 'How to use SweetSpot' })
        await expect(intro).toContainText('Pick a scenario')
        await page.getByRole('button', { name: 'Hide this introduction' }).click()
        await expect(intro).toHaveCount(0)
        const link = page.getByRole('link', { name: 'How to use SweetSpot' })
        await expect(link).toBeFocused()

        await page.reload()
        await expect(page.getByRole('radio')).toHaveCount(SCENARIOS)
        await expect(intro).toHaveCount(0)
        await link.click()
        await expect(intro).toBeVisible()
    })

    test('on phones, changes are tried from a sheet that keeps the charts in view', async ({ page, isMobile }) => {
        test.skip(!isMobile, 'the sheet is only used on phones')
        await open(page)
        await page.getByRole('radio', { name: 'Treating a hypo' }).check()
        const sheet = page.getByRole('button', { name: /^Try a change/ })
        await expect(sheet).toHaveAttribute('aria-expanded', 'false')
        await expect(page.getByRole('button', { name: 'Too much: 60g' })).toBeHidden()

        await sheet.click()
        await page.getByRole('button', { name: 'Too much: 60g' }).click()
        // the sheet closes, keeps the focus, and the charts are shown
        await expect(sheet).toHaveAttribute('aria-expanded', 'false')
        await expect(sheet).toBeFocused()
        await expect(page.getByRole('status')).toContainText('With change')
        await expect(page.getByRole('heading', { name: 'What happens to glucose' })).toBeInViewport()
    })

    test('glucose readings are hidden in the timeline at first', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Taking correction doses too close together' }).check()
        await page.getByRole('button', { name: 'Edit the day yourself' }).click()
        const show = page.getByLabel(/Show glucose readings/)
        await expect(show).not.toBeChecked()
        const rows = page.locator('.timeline-row')
        const withoutReadings = await rows.count()
        await show.check()
        await expect(rows).not.toHaveCount(withoutReadings)
    })
})

test.describe('offline app', () => {

    test('the app can be installed', async ({ page }) => {
        await open(page)
        const href = await page.locator('link[rel=manifest]').getAttribute('href')
        const manifest = await (await page.request.get(href!)).json()
        expect(manifest).toMatchObject({ short_name: 'SweetSpot', display: 'standalone',
            start_url: './SweetSpot.html' })
        for (const icon of manifest.icons) {
            expect((await page.request.get(icon.src)).ok()).toBe(true)
        }
    })

    test('once opened, it works without a connection', async ({ page, context, browserName }) => {
        test.skip(browserName !== 'chromium', 'offline emulation with service workers needs Chromium')
        await open(page)
        // wait until the app is kept on the device and controls the page
        await page.evaluate(async () => {
            await navigator.serviceWorker.ready
            if (!navigator.serviceWorker.controller) {
                await new Promise((resolve) => navigator.serviceWorker
                    .addEventListener('controllerchange', resolve, { once: true }))
            }
        })
        await context.setOffline(true)
        await page.reload()
        await expect(page.getByRole('radio')).toHaveCount(SCENARIOS)
        await page.getByRole('radio', { name: 'Treating a hypo' }).check()
        await tryChange(page, 'Too much: 60g')
        await expect(page.getByRole('status')).toContainText('With change')
        await context.setOffline(false)
    })
})

test.describe('uploaded days', () => {

    test('a CSV file is loaded, and timeline errors are shown before simulating', async ({ page }) => {
        await open(page)
        await page.getByLabel('Upload a file').setInputFiles(sampleMDI)
        await expect(page.getByText('Using SampleDayMDI.csv (SweetSpot CSV file)')).toBeVisible()
        // results of the learner's own data are not a prediction for them
        await expect(page.locator('.lt1-results .own-data-notice'))
            .toContainText('They are not a prediction for you')
        const status = page.getByRole('status')
        await expect(status).toContainText('Original day:')
        const before = await status.textContent()

        // an impossible amount is reported, and nothing is simulated
        const bolus = await timelineRow(page, 'bolus')
        await bolus.getByLabel(/: amount$/).fill('-3')
        await page.getByRole('button', { name: 'Show this change' }).click()
        const problems = page.getByRole('alert').filter({ hasText: 'There is a problem' })
        await expect(problems).toContainText('The amount must be 0 or more')
        await expect(problems).toBeFocused()
        await expect(status).toHaveText(before!)

        // once fixed, the change is compared with the original day
        await bolus.getByLabel(/: amount$/).fill('4')
        await page.getByRole('button', { name: 'Show this change' }).click()
        await expect(status).toContainText('With change')
        await expect(page.getByRole('button', { name: 'Undo all changes' })).toBeVisible()
    })

    test('amounts nobody takes are refused, large ones are questioned', async ({ page }) => {
        await open(page)
        await page.getByLabel('Upload a file').setInputFiles(sampleMDI)
        await expect(page.locator('.timeline-row').first()).toBeAttached()
        const bolus = await timelineRow(page, 'bolus')
        const show = page.getByRole('button', { name: 'Show this change' })
        const status = page.getByRole('status')

        // 1000 units cannot be right
        await bolus.getByLabel(/: amount$/).fill('1000')
        await show.click()
        await expect(page.getByRole('alert').filter({ hasText: 'There is a problem' }))
            .toContainText('The quick-acting insulin dose (units) must be at most 100')
        await expect(status).not.toContainText('With change')

        // 50 units is allowed, but looks like a typing mistake (5.0)
        await bolus.getByLabel(/: amount$/).fill('50')
        await show.click()
        await expect(status).toContainText('With change')
        const warning = page.locator('.results-warning')
        await expect(warning).toContainText('Check these amounts')
        await expect(warning).toContainText('50 units')
        await expect(warning).toContainText('Check that it is not a typing mistake')
    })

    test('results that are not possible are not presented as results', async ({ page }) => {
        await open(page)
        await page.getByLabel('Upload a file').setInputFiles(sampleMDI)
        await expect(page.locator('.timeline-row').first()).toBeAttached()
        const bolus = await timelineRow(page, 'bolus')
        await bolus.getByLabel(/: amount$/).fill('100')
        await page.getByRole('button', { name: 'Show this change' }).click()
        await expect(page.getByRole('alert').filter({ hasText: 'the model cannot show what would happen' }))
            .toContainText('Do not read anything into these results')
    })

    test('entries that are too far apart, e.g. a mistyped year, are refused', async ({ page }) => {
        await open(page)
        await page.getByLabel('Upload a file').setInputFiles(sampleMDI)
        await expect(page.locator('.timeline-row').first()).toBeAttached()
        const bolus = await timelineRow(page, 'bolus')
        await bolus.getByLabel(/: time$/).fill('2062-10-05T07:30')
        await page.getByRole('button', { name: 'Show this change' }).click()
        const problems = page.getByRole('alert').filter({ hasText: 'There is a problem' })
        await expect(problems).toContainText('The entries are more than 3 days apart')
        await expect(problems).toContainText('Check the dates.')
        await expect(problems).toBeFocused()
        await expect(page.getByRole('status')).not.toContainText('With change')
    })

    test('timeline fields are named after their entry, for screen readers', async ({ page }) => {
        await open(page)
        await page.getByLabel('Upload a file').setInputFiles(sampleMDI)
        await expect(page.locator('.timeline-row').first()).toBeAttached()
        const bolus = await timelineRow(page, 'bolus')
        await expect(bolus.getByRole('spinbutton').first())
            .toHaveAccessibleName(/^\d\d:\d\d quick-acting insulin: amount$/)
        const remove = bolus.getByRole('button')
        await expect(remove).toHaveText(/^Remove/)
        await expect(remove).toHaveAccessibleName(/^Remove \d\d:\d\d quick-acting insulin$/)
        const names = await page.locator('.timeline-row .cell-value').evaluateAll(
            (inputs) => inputs.map((input) => input.getAttribute('aria-label')))
        expect(new Set(names).size).toBe(names.length)
    })

    test('a file that cannot be read gives a clear message', async ({ page }) => {
        await open(page)
        await upload(page, 'bad.csv', 'time,type,value\n2026-10-05 08:00,nph,10\n')
        await expect(page.getByRole('alert')).toContainText(
            'We could not read bad.csv. Line 2: unknown event type "nph"')
    })

    test('a Dexcom Clarity export is read, saying what was not used', async ({ page }) => {
        await open(page)
        await upload(page, 'clarity.csv', [
            'Index,Timestamp (YYYY-MM-DDThh:mm:ss),Event Type,Event Subtype,Patient Info,'
                + 'Device Info,Source Device ID,Glucose Value (mmol/L),Insulin Value (u),'
                + 'Carb Value (grams),Duration (hh:mm:ss)',
            '1,,FirstName,,A,,,,,,',
            '2,2026-10-05T07:00:00,EGV,,,,,6.2,,,',
            '3,2026-10-05T07:30:00,Insulin,Fast-Acting,,,,,5,,',
            '4,2026-10-05T07:30:00,Carbs,,,,,,,45,',
            '5,2026-10-05T09:00:00,Alert,High,,,,,,,',
        ].join('\n'))
        await expect(page.getByText('Using clarity.csv (Dexcom Clarity export).')).toBeVisible()
        await expect(page.getByText('1 other entries (such as alert) were not used.')).toBeVisible()
        await expect(page.getByRole('status')).toContainText('Original day:')
    })

    test('the LibreView sample file is read', async ({ page }) => {
        await open(page)
        await page.getByLabel('Upload a file').setInputFiles(fileURLToPath(
            new URL('../examples/PatientData/SampleDayLibreView.csv', import.meta.url)))
        await expect(page.getByText('Using SampleDayLibreView.csv (LibreView export).')).toBeVisible()
        await expect(page.getByText(/taken as glargine/)).toBeVisible()
        await expect(page.getByRole('status')).toContainText('Original day:')
    })

    test('Nightscout entries and treatments are read together', async ({ page }) => {
        await open(page)
        const at = (h: number) => new Date(2026, 9, 5, h).toISOString()
        await page.getByLabel('Upload a file').setInputFiles([
            { name: 'entries.json', mimeType: 'application/json', buffer: Buffer.from(
                JSON.stringify([{ type: 'sgv', sgv: 110, dateString: at(7) }])) },
            { name: 'treatments.json', mimeType: 'application/json', buffer: Buffer.from(
                JSON.stringify([{ eventType: 'Meal Bolus', created_at: at(8), insulin: 5, carbs: 45 }])) },
        ])
        await expect(page.getByText('Using entries.json, treatments.json (Nightscout download).'))
            .toBeVisible()
        await expect(page.getByRole('status')).toContainText('Original day:')
    })

    test('UK dates and quoted cells are read correctly', async ({ page }) => {
        await open(page)
        await upload(page, 'uk.csv', '"time","type","value"\n"05/10/2026 08:00","bolus","4"\n')
        await expect(page.getByText(/Showing 8am on Monday 5 October/)).toBeVisible()
    })

    test('a file with several days is looked at one day at a time', async ({ page }) => {
        await open(page)
        const pad = (n: number) => String(n).padStart(2, '0')
        let csv = 'time,type,value\n'
        for (let day = 1; day <= 3; day++) {
            for (let hour = 0; hour < 24; hour++) {
                csv += `2026-10-${pad(day)} ${pad(hour)}:00,glucose,6.0\n`
            }
            csv += `2026-10-${pad(day)} 08:00,bolus,${day}\n`
        }
        await upload(page, 'days.csv', csv)

        const day = page.getByLabel('Day to look at')
        await expect(day.locator('option')).toHaveCount(3)
        await day.selectOption({ label: 'Saturday 3 October' })
        await expect(page.getByText(/Showing 12am on Saturday 3 October/)).toBeVisible()

        // the 24 readings are hidden in the timeline at first
        await page.getByRole('button', { name: 'Edit the day yourself' })
            .evaluate((b) => b.getAttribute('aria-expanded') === 'false' && (<HTMLElement>b).click())
        await expect(page.getByLabel('Show glucose readings (24)')).not.toBeChecked()
        await expect(page.locator('.timeline-row')).toHaveCount(1)
    })
})

test.describe('layout and accessibility', () => {

    test('the page never scrolls sideways', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Exercise after a meal' }).check()
        await tryChange(page, 'Half the lunch insulin')
        const overflow = await page.evaluate(() =>
            document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect(overflow).toBeLessThanOrEqual(0)
    })

    test('ids are unique, so labels and descriptions point to one element', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Treating a hypo' }).check()
        const duplicates = await page.evaluate(() => {
            const count = new Map<string, number>()
            document.querySelectorAll('[id]').forEach((e) =>
                count.set(e.id, (count.get(e.id) ?? 0) + 1))
            return [...count].filter(([, n]) => n > 1).map(([id]) => id)
        })
        expect(duplicates).toEqual([])
    })

    test('the page has one h1, and a skip link as the first stop', async ({ page }) => {
        await open(page)
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Practise insulin and food decisions')
        await page.keyboard.press('Tab')
        const skip = page.getByRole('link', { name: 'Skip to main content' })
        // WebKit only moves to links with Tab when the system says so
        test.skip(!(await skip.evaluate((link) => link === document.activeElement)),
            'Tab does not reach links in this browser')
        await expect(skip).toBeVisible()
        await page.keyboard.press('Enter')
        await expect(page.locator('main')).toBeFocused()
    })

    test('the accessibility statement and privacy notice have no WCAG 2.2 AA problems', async ({ page }) => {
        await open(page)
        await page.getByRole('link', { name: 'Accessibility statement' }).click()
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Accessibility statement for SweetSpot')
        await expect(page.getByText(/partially compliant/)).toBeVisible()
        expect(await accessibilityViolations(page)).toEqual([])
        await page.getByRole('link', { name: 'Privacy' }).click()
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy')
        await expect(page.getByText(/does not collect, store or send any personal information/)).toBeVisible()
        expect(await accessibilityViolations(page)).toEqual([])
        await page.getByRole('link', { name: 'Back to SweetSpot' }).click()
        await expect(page.getByRole('radio')).toHaveCount(SCENARIOS)
    })

    test('lines can be shown and hidden with a keyboard, in both charts', async ({ page, isMobile }) => {
        test.skip(isMobile, 'keyboard test on computers')
        await open(page)
        await page.getByRole('radio', { name: 'Taking correction doses too close together' }).check()
        await tryChange(page, '1 correction, then wait')
        await expect(page.getByRole('status')).toContainText('With change (1 correction')
        await tryChange(page, '2 corrections')
        await expect(page.getByRole('status')).toContainText('With change (2 corrections)')

        const glucose = page.locator('.chart-legend').first()
        const insulin = page.locator('.chart-legend').nth(1)
        const earlier = (list: typeof glucose) => list.getByRole('button', { name: '1 correction, then wait' })

        // the earlier change is hidden in both charts, and their legends say so
        await expect(earlier(glucose)).toHaveAttribute('aria-pressed', 'false')
        await expect(earlier(insulin)).toHaveAttribute('aria-pressed', 'false')
        await expect(earlier(glucose)).toContainText('(hidden)')

        // keyboard only: move to the change and show it
        await earlier(glucose).focus()
        await page.keyboard.press('Space')
        await expect(earlier(glucose)).toHaveAttribute('aria-pressed', 'true')
        await expect(earlier(insulin)).toHaveAttribute('aria-pressed', 'true')
        await expect(earlier(glucose)).toBeFocused()

        // and hidden again
        await page.keyboard.press('Enter')
        await expect(earlier(glucose)).toHaveAttribute('aria-pressed', 'false')
        await expect(earlier(insulin)).toHaveAttribute('aria-pressed', 'false')
        await expect(glucose.getByRole('button', { name: 'Original day' })).toHaveAttribute('aria-pressed', 'true')
        // one legend for each chart: colours, lines with their symbols, and the target range
        await expect(glucose).toContainText('High (above 10)')
        await expect(glucose).toContainText('Target range 3.9–10.0')
        await expect(insulin.getByRole('button', { name: 'Marks: Original meal', exact: true })).toBeVisible()
        expect(await glucose.locator('img').first().getAttribute('src')).toMatch(/^data:image\/png/)
    })

    test('the start page has no WCAG 2.2 AA problems', async ({ page }) => {
        await open(page)
        expect(await accessibilityViolations(page)).toEqual([])
    })

    test('a scenario with a change has no WCAG 2.2 AA problems', async ({ page }) => {
        await open(page)
        await page.getByRole('radio', { name: 'Treating a hypo' }).check()
        await tryChange(page, 'Too much: 60g')
        // without motion, the section opens at once, so the check sees it
        // fully open rather than half-way through the animation
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.getByRole('button', { name: 'Edit the day yourself' }).click()
        await expect(page.getByRole('status')).toContainText('With change')
        // on phones, entries scrolled half under the bars at the bottom of
        // the screen count as small targets; check from a fixed position
        await page.evaluate(() => window.scrollTo(0, 0))
        expect(await accessibilityViolations(page)).toEqual([])
    })
})
