/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { expect } from 'chai'
import { ICON_COLORS, ICON_PATHS, MARK_SIZE, iconSvg, iconUrl, spreadMarks } from '../../src/frontend/util/EventIcons.js'
import { PATIENT_EVENT_TYPES } from '../../src/types/PatientEvent.js'
import { TOUR_CHANGE_STEP, TOUR_SCENARIO, TOUR_SCENARIO_STEP, TOUR_STEPS } from '../../src/frontend/util/TourSteps.js'
import { getTeachingScenarios } from '../../src/common/TeachingScenarios.js'

/** relative luminance and contrast (WCAG) of #rrggbb colours */
function luminance(hex: string): number {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
function contrastWithWhite(hex: string): number {
    return 1.05 / (luminance(hex) + 0.05)
}

describe("EventIcons", () => {
    it("should have a picture for every kind of entry of a day", () => {
        for (const type of PATIENT_EVENT_TYPES) {
            expect(ICON_PATHS[type], type).to.be.a("string").and.not.empty
            expect(ICON_COLORS[type], type).to.match(/^#[0-9A-Fa-f]{6}$/)
        }
    })

    it("should use colours on which a white picture can be seen (3:1 or more)", () => {
        for (const [kind, color] of Object.entries(ICON_COLORS)) {
            expect(contrastWithWhite(color), kind).to.be.at.least(3)
        }
    })

    it("should draw the original day white with a coloured edge, and a change filled", () => {
        const solid = iconSvg("bolus", "solid")
        const hollow = iconSvg("bolus", "hollow")
        expect(solid).to.contain(`<circle cx="12" cy="12" r="10.5" fill="${ICON_COLORS.bolus}"`)
        expect(solid).to.contain('stroke="#ffffff"')
        expect(hollow).to.contain('<circle cx="12" cy="12" r="10.5" fill="#ffffff"')
        expect(hollow).not.to.equal(solid)
    })

    it("should tell background insulin from quick-acting insulin by shape, not only colour", () => {
        expect(iconSvg("longacting", "solid")).to.contain("<rect").and.not.contain("<circle")
        expect(iconSvg("bolus", "solid")).to.contain("<circle").and.not.contain("<rect")
        expect(iconSvg("carbs", "solid")).to.contain(ICON_PATHS.carbs)
        expect(ICON_PATHS.carbs).not.to.equal(ICON_PATHS.bolus)
    })

    it("should give the plain drawing without a badge, as an address for images", () => {
        expect(iconSvg("carbs")).not.to.match(/<circle|<rect/)
        expect(iconUrl("carbs")).to.match(/^data:image\/svg\+xml,%3Csvg/)
    })
})

describe("spreadMarks", () => {
    it("should leave marks that do not touch where they are", () => {
        expect(spreadMarks([{ x: 10, y: 10 }, { x: 100, y: 10 }, { x: 10, y: 80 }]))
            .to.deep.equal([10, 100, 10])
    })

    it("should place a dose and a meal at the same spot side by side, around the spot", () => {
        const xs = spreadMarks([{ x: 100, y: 50, kind: "dose" }, { x: 300, y: 50, kind: "dose" },
            { x: 100, y: 52, kind: "meal" }])
        expect(xs[1]).to.equal(300)
        expect(xs[2] - xs[0]).to.be.at.least(MARK_SIZE)
        expect((xs[0] + xs[2]) / 2).to.equal(100)
    })

    it("should keep an entry that a change left as it was on top of the original", () => {
        const xs = spreadMarks([{ x: 100, y: 50, kind: "dose" }, { x: 100, y: 50, kind: "meal" },
            { x: 100, y: 50, kind: "dose" }, { x: 100, y: 50, kind: "meal" }])
        expect(xs[0]).to.equal(xs[2])
        expect(xs[1]).to.equal(xs[3])
        expect(xs[1] - xs[0]).to.be.at.least(MARK_SIZE)
        // alone, they stay where they are
        expect(spreadMarks([{ x: 100, y: 50, kind: "dose" }, { x: 100, y: 50, kind: "dose" }]))
            .to.deep.equal([100, 100])
    })

    it("should separate doses of the same kind that nearly cover each other", () => {
        const xs = spreadMarks([{ x: 100, y: 50, kind: "dose" }, { x: 100, y: 60, kind: "dose" }])
        expect(xs[1] - xs[0]).to.be.at.least(MARK_SIZE)
    })

    it("should keep whole marks within the left edge", () => {
        const xs = spreadMarks([{ x: 40, y: 50, kind: "dose" }, { x: 40, y: 50, kind: "meal" }], 40)
        expect(xs[0]).to.equal(40 + MARK_SIZE / 2)
        expect(xs[1] - xs[0]).to.be.at.least(MARK_SIZE)
    })
})

describe("TourSteps", () => {
    const scenarios = getTeachingScenarios(new Date(2026, 0, 5))

    it("should be shown on a scenario with changes to try", () => {
        const scenario = scenarios.find((s) => s.id === TOUR_SCENARIO)
        expect(scenario, TOUR_SCENARIO).not.to.be.undefined
        expect(scenario!.whatIfs.length).to.be.greaterThan(0)
        expect(scenario!.quiz).not.to.be.undefined
    })

    it("should open the scenario before the steps that point at it, and try a change before comparing", () => {
        const first = TOUR_STEPS.findIndex((s) => s.target)
        expect(TOUR_SCENARIO_STEP).to.be.at.most(first)
        expect(TOUR_STEPS[TOUR_CHANGE_STEP].title).to.contain("Try a change")
        expect(TOUR_STEPS[TOUR_CHANGE_STEP + 1].title).to.contain("Compare")
    })

    it("should begin and end with steps for the whole page, and end with the safety message", () => {
        expect(TOUR_STEPS[0].target).to.be.undefined
        const last = TOUR_STEPS[TOUR_STEPS.length - 1]
        expect(last.target).to.be.undefined
        expect(last.text).to.contain("It cannot tell you what dose to take")
    })

    it("should be in short sentences", () => {
        for (const step of TOUR_STEPS) {
            for (const sentence of step.text.split(/(?<=[.?!])\s+/)) {
                expect(sentence.split(/\s+/).length, sentence).to.be.at.most(25)
            }
        }
    })
})
