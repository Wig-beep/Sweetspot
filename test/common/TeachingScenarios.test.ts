/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { expect } from 'chai'
import { computeGlucoseMetrics, GlucoseMetrics } from '../../src/common/GlucoseMetrics.js'
import { toMmolL } from '../../src/common/GlucoseUnits.js'
import { simulateEvents } from '../../src/common/SimulateEvents.js'
import {
    getTeachingScenarios,
    TeachingScenario
} from '../../src/common/TeachingScenarios.js'
import VirtualPatientUvaPadova from '../../src/core/models/UvaPadova_T1DMS.js'
import IdealCGM from '../../src/core/sensors/IdealCGM.js'
import PatientEvent from '../../src/types/PatientEvent.js'

const day = new Date(2026, 9, 5)
const scenarios = getTeachingScenarios(day)

/** simulates events with the default patient, over the scenario's span */
function simulate(scenario: TeachingScenario, events: PatientEvent[]) {
    const { results, usedExerciseModel } = simulateEvents(events,
        new VirtualPatientUvaPadova(), new IdealCGM(),
        spanOf(scenario))
    return { metrics: computeGlucoseMetrics(results), usedExerciseModel }
}

/** time span covering the logged day and all what-ifs of a scenario */
function spanOf(scenario: TeachingScenario) {
    const all = [scenario.events, ...scenario.whatIfs.map((w) => w.events)].flat()
    const times = all.map((e) => e.time.valueOf())
    return {
        t0: new Date(Math.min(...times)),
        tmax: new Date(Math.max(...times) + 6 * 3600e3),
    }
}

function whatIf(scenario: TeachingScenario, label: string): GlucoseMetrics {
    const w = scenario.whatIfs.find((w) => w.label === label)
    expect(w, label).to.not.be.undefined
    return simulate(scenario, w!.events).metrics
}

function scenario(id: string): TeachingScenario {
    const s = scenarios.find((s) => s.id === id)
    expect(s, id).to.not.be.undefined
    return s!
}

describe("TeachingScenarios", function () {
    this.timeout(30000)

    it("should have unique ids and what-ifs that differ from the logged day", () => {
        expect(new Set(scenarios.map((s) => s.id)).size).to.equal(scenarios.length)
        for (const s of scenarios) {
            expect(s.whatIfs.length, s.id).to.be.greaterThan(0)
            for (const w of s.whatIfs) {
                expect(JSON.stringify(w.events), `${s.id}: ${w.label}`)
                    .to.not.equal(JSON.stringify(s.events))
            }
        }
    })

    it("should simulate a day without exercise with the exercise model if asked", () => {
        // e.g. a what-if that removes the exercise from a day with exercise
        const s = scenario("exercise")
        const withoutExercise = s.events.filter((e) => e.type !== "exercise")
        const patient = new VirtualPatientUvaPadova()
        expect(simulateEvents(withoutExercise, patient, new IdealCGM(), spanOf(s))
            .usedExerciseModel).to.be.false
        expect(simulateEvents(withoutExercise, patient, new IdealCGM(), spanOf(s),
            undefined, true).usedExerciseModel).to.be.true
    })

    // the lessons each scenario is meant to show

    it("bolus timing: injecting before eating lowers the peak, late raises it", () => {
        const s = scenario("bolus-timing")
        const logged = simulate(s, s.events).metrics
        expect(whatIf(s, "15 minutes before eating").maxGlucose)
            .to.be.lessThan(logged.maxGlucose - 0.4)
        expect(whatIf(s, "1 hour after eating").maxGlucose)
            .to.be.greaterThan(logged.maxGlucose + 1)
    })

    it("stacking: repeated corrections cause a hypo, one correction does not", () => {
        const s = scenario("stacking")
        const logged = simulate(s, s.events).metrics
        expect(logged.minGlucose).to.be.lessThan(3)
        expect(whatIf(s, "1 correction, then wait").minGlucose)
            .to.be.greaterThan(4)
    })

    it("high-fat meal: all the insulin at the start causes a hypo, the same dose split does not", () => {
        const s = scenario("high-fat-meal")
        const logged = simulate(s, s.events).metrics
        expect(logged.minGlucose).to.be.lessThan(3.5)
        const split = whatIf(s, "Half at the start, half at the end")
        expect(split.minGlucose).to.be.greaterThan(4)
        expect(split.timeBelowRange).to.equal(0)
        expect(split.timeInRange).to.be.greaterThan(logged.timeInRange + 15)
        // extra insulin for the fat is the worst choice
        expect(whatIf(s, "11 units all at once").minGlucose).to.be.lessThan(2.5)
    })

    it("high-fat meal: the same 80g and 8 units in every version except the extra insulin", () => {
        const s = scenario("high-fat-meal")
        const total = (events: PatientEvent[], type: string) => events
            .filter((e) => e.type === type).reduce((sum, e) => sum + e.value, 0)
        for (const events of [s.events, ...s.whatIfs.slice(0, 2).map((w) => w.events)]) {
            expect(total(events, "carbs")).to.equal(80)
            expect(total(events, "bolus")).to.equal(8)
        }
        expect(total(s.whatIfs[2].events, "bolus")).to.equal(11)
    })

    it("exercise: uses the exercise model; usual dose causes a hypo, adjusting prevents it", () => {
        const s = scenario("exercise")
        const logged = simulate(s, s.events)
        expect(logged.usedExerciseModel).to.be.true
        expect(logged.metrics.minGlucose).to.be.lessThan(3.9)
        expect(whatIf(s, "Half the insulin and 15g of carbs").minGlucose).to.be.greaterThan(4)
    })

    it("exercise: a glucose check before the jog is in the range to start (7 to 15)", () => {
        const s = scenario("exercise")
        const check = s.events.find((e) => e.type === "glucose" && e.time.getHours() === 14)!
        expect(check.value).to.be.within(7, 15)
    })

    it("hypo: the glucose treated is a hypo by the DAFNE definition (below 3.5), in the model too", () => {
        const s = scenario("hypo-treatment")
        const treated = s.events.find((e) => e.type === "carbs" && e.time.getHours() === 17)!
        const reading = s.events.find((e) => e.type === "glucose" && e.time.getTime() === treated.time.getTime())!
        expect(reading.value).to.be.lessThan(3.5)
        // without treatment, the model is also below 3.5 at that time
        const untreated = s.events.filter((e) => e !== treated)
        const { results } = simulateEvents(untreated, new VirtualPatientUvaPadova(), new IdealCGM(), spanOf(s))
        const modelled = results.reduce((best, r) => Math.abs(r.t.valueOf() - treated.time.valueOf())
            < Math.abs(best.t.valueOf() - treated.time.valueOf()) ? r : best)
        expect(toMmolL(modelled.y.Gp)).to.be.within(reading.value - 0.3, reading.value + 0.3)
    })

    it("hypo: one 15 g treatment is not enough, repeating it helps, 60 g overshoots", () => {
        const s = scenario("hypo-treatment")
        const logged = simulate(s, s.events).metrics
        const repeated = whatIf(s, "15g, check again, 15g more")
        expect(repeated.timeBelowRange).to.be.lessThan(logged.timeBelowRange / 2)
        expect(whatIf(s, "Too much: 60g").maxGlucose)
            .to.be.greaterThan(repeated.maxGlucose + 1.5)
        expect(whatIf(s, "Right lunch dose").minGlucose).to.be.greaterThan(4)
    })

    describe("quizzes", () => {
        it("should have one right answer, and changes that exist", () => {
            for (const s of scenarios) {
                expect(s.quiz, s.id).to.not.be.undefined
                const answers = s.quiz!.answers
                expect(answers.filter((a) => a.correct).length, s.id).to.equal(1)
                for (const answer of answers) {
                    if (answer.whatIf) {
                        expect(s.whatIfs.map((w) => w.label), s.id).to.include(answer.whatIf)
                    }
                    expect(answer.feedback, s.id).to.match(answer.correct ? /^Right\./ : /^Not quite\./)
                }
            }
        })

        it("should have as right answer the choice with the most time in range", () => {
            for (const s of scenarios) {
                const tir = s.quiz!.answers.map((answer) => (answer.whatIf
                    ? whatIf(s, answer.whatIf)
                    : simulate(s, s.events).metrics).timeInRange)
                const best = tir.indexOf(Math.max(...tir))
                expect(s.quiz!.answers[best].correct, `${s.id}: ${tir.map((t) => t.toFixed(0))}`)
                    .to.be.true
            }
        })
    })

    describe("plain English", () => {
        /** syllables of a word, estimated */
        const syllables = (word: string) => {
            let w = word.toLowerCase().replace(/[^a-z]/g, "")
            if (w.length <= 3) return 1
            w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "")
            return Math.max(1, (w.match(/[aeiouy]{1,2}/g) ?? []).length)
        }
        const sentences = (text: string) => text.split(/(?<=[.!?])\s+/).filter((s) => s.trim())
        /** Flesch-Kincaid grade; reading age is about the grade plus 5 */
        const grade = (text: string) => {
            const words = text.split(/\s+/).filter(Boolean)
            return 0.39 * words.length / sentences(text).length
                + 11.8 * words.reduce((sum, w) => sum + syllables(w), 0) / words.length - 15.59
        }

        it("should keep scenario texts easy to read (NHS: short sentences, common words)", () => {
            for (const s of scenarios) {
                const texts: Record<string, string> = {
                    goal: s.goal, story: s.story, "key points": s.keyPoints.join(" "),
                    changes: s.whatIfs.map((w) => w.description).join(" "),
                    "quiz feedback": s.quiz!.answers.map((a) => a.feedback).join(" "),
                }
                for (const [part, text] of Object.entries(texts)) {
                    expect(grade(text), `${s.id} ${part}: reading grade`).to.be.at.most(8)
                    for (const sentence of sentences(text)) {
                        expect(sentence.split(/\s+/).length, `${s.id} ${part}: "${sentence}"`)
                            .to.be.at.most(25)
                    }
                }
            }
        })
    })
})
