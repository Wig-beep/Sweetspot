/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { expect } from 'chai'
import { computeGlucoseMetrics, GlucoseMetrics } from '../../src/common/GlucoseMetrics.js'
import { sortByTime } from '../../src/common/PatientEvents.js'
import { toMmolL } from '../../src/common/GlucoseUnits.js'
import { scaleInsulinSensitivity } from '../../src/common/InsulinSensitivity.js'
import { simulateEvents } from '../../src/common/SimulateEvents.js'
import {
    getTeachingScenarios,
    TeachingScenario
} from '../../src/common/TeachingScenarios.js'
import VirtualPatientUvaPadova from '../../src/core/models/UvaPadova_T1DMS.js'
import IdealCGM from '../../src/core/sensors/IdealCGM.js'
import PatientEvent from '../../src/types/PatientEvent.js'
import { SimulationResult } from '../../src/types/SimulationResult.js'

const day = new Date(2026, 9, 5)
const scenarios = getTeachingScenarios(day)

/** simulates events with the default patient, over the scenario's span */
function simulate(scenario: TeachingScenario, events: PatientEvent[]) {
    const patient = new VirtualPatientUvaPadova()
    if (scenario.insulinSensitivity !== undefined) {
        // as the app does: the whole day of the scenario is with this person
        expect(scaleInsulinSensitivity(patient, scenario.insulinSensitivity)).to.be.true
    }
    // as the app does: the days before a change are those of the original day
    const { results, usedExerciseModel } = simulateEvents(events,
        patient, new IdealCGM(),
        spanOf(scenario), undefined, undefined, scenario.events)
    return { metrics: computeGlucoseMetrics(results), usedExerciseModel, results }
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
    return simulate(scenario, whatIfEvents(scenario, label)).metrics
}

/** events of the named change of a scenario */
function whatIfEvents(scenario: TeachingScenario, label: string): PatientEvent[] {
    const w = scenario.whatIfs.find((w) => w.label === label)
    expect(w, label).to.not.be.undefined
    return w!.events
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

    describe("background insulin and carb counting", () => {
        /** glucose of a simulated day at a time, in mmol/L */
        const glucoseAt = (results: SimulationResult[], time: Date) => toMmolL(results.reduce((b, r) =>
            Math.abs(r.t.valueOf() - time.valueOf()) < Math.abs(b.t.valueOf() - time.valueOf()) ? r : b).y.Gp)
        const on = (h: number, m = 0) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m)
        /** checks that the readings of a day are what the model shows without the carbs taken from then on */
        const checkReadings = (s: TeachingScenario, events: PatientEvent[], from: Date) => {
            const readings = events.filter((e) => e.type === "glucose" && e.time >= from)
            expect(readings.length).to.be.greaterThan(0)
            for (const reading of readings) {
                // what was eaten at the time of the reading, or later, is not in it yet
                const before = events.filter((e) => !(e.type === "carbs"
                    && e.time >= reading.time && e.time.getHours() === reading.time.getHours()))
                expect(glucoseAt(simulate(s, before).results, reading.time),
                    `${s.id}: reading at ${reading.time.toTimeString().slice(0, 5)}`)
                    .to.be.within(reading.value - 0.15, reading.value + 0.15)
            }
        }
        const doses = (events: PatientEvent[], type = "longacting") =>
            events.filter((e) => e.type === type).map((e) => e.value)

        it("missed dose: glucose drifts up, the usual dose keeps it in range", () => {
            const s = scenario("missed-background")
            const logged = simulate(s, s.events).metrics
            expect(logged.timeAboveRange).to.be.greaterThan(50)
            expect(logged.maxGlucose).to.be.greaterThan(14)
            expect(logged.timeBelowRange).to.equal(0)
            const usual = whatIf(s, "The usual background dose")
            expect(usual.timeInRange).to.be.greaterThan(90)
            // larger meal doses lower the peaks but leave the glucose high
            const atMeals = whatIf(s, "More insulin at meals")
            expect(atMeals.timeAboveRange).to.be.greaterThan(15)
            expect(atMeals.timeInRange).to.be.lessThan(usual.timeInRange - 15)
        })

        it("missed dose: the day starts at 10pm the evening before, without an injection that night", () => {
            const s = scenario("missed-background")
            const first = sortByTime(s.events)[0]
            expect(first.type).to.equal("glucose")
            expect(first.time).to.deep.equal(on(-2))
            expect(s.events.filter((e) => e.type === "longacting").map((e) => e.time))
                .to.deep.equal([on(22)])
            expect(doses(whatIfEvents(s, "The usual background dose"))).to.deep.equal([16, 16])
            // no change takes the dose late: the workbooks give no rule for it
            for (const w of s.whatIfs) {
                expect(w.events.filter((e) => e.type === "longacting")
                    .every((e) => e.time.getHours() === 22), w.label).to.be.true
            }
        })

        it("missed dose: the readings are what the model shows, on the days that have them", () => {
            const s = scenario("missed-background")
            checkReadings(s, s.events, on(0))
            // the morning reading belongs to a night without the dose
            const morning = (events: PatientEvent[]) =>
                events.some((e) => e.type === "glucose" && e.time.getHours() === 7)
            expect(morning(whatIfEvents(s, "The usual background dose"))).to.be.false
            expect(morning(whatIfEvents(s, "More insulin at meals"))).to.be.true
            checkReadings(s, whatIfEvents(s, "More insulin at meals"), on(0))
        })

        it("missed dose: a change never brings the missed dose back", () => {
            const s = scenario("missed-background")
            const logged = simulate(s, s.events)
            // moving the next injection earlier or later, or adding one in the
            // morning: the night stays without background insulin
            const moved = (time: Date) => s.events.map((e) =>
                e.type === "longacting" ? { ...e, time } : e)
            const late: PatientEvent = { time: on(7, 30), type: "longacting", value: 16, insulin: "glargine" }
            for (const events of [moved(on(21, 45)), moved(on(21)), moved(on(23)), [...s.events, late]]) {
                const changed = simulate(s, sortByTime(events))
                expect(glucoseAt(changed.results, on(7, 30)))
                    .to.be.closeTo(glucoseAt(logged.results, on(7, 30)), 0.05)
                expect(glucoseAt(changed.results, on(7, 30))).to.be.greaterThan(9)
            }
        })

        it("too much background insulin: a hypo when lunch is missed, less insulin prevents it", () => {
            const s = scenario("too-much-background")
            const logged = simulate(s, s.events).metrics
            expect(logged.timeBelowRange).to.be.greaterThan(0)
            expect(logged.minGlucose).to.be.lessThan(3.5)
            const less = whatIf(s, "Less background insulin")
            expect(less.timeBelowRange).to.equal(0)
            expect(less.minGlucose).to.be.greaterThan(5)
            // eating lunch hides it during the day, but the night ends low
            const withLunch = simulate(s, whatIfEvents(s, "Lunch as usual"))
            expect(glucoseAt(withLunch.results, on(16))).to.be.greaterThan(7)
            expect(withLunch.metrics.minGlucose).to.be.lessThan(4)
            expect(glucoseAt(withLunch.results, on(28))).to.be.lessThan(4)
            expect(withLunch.metrics.timeInRange).to.be.lessThan(less.timeInRange)
        })

        it("too much background insulin: the hypo is treated as the hypo scenario teaches", () => {
            const s = scenario("too-much-background")
            checkReadings(s, s.events, on(0))
            const readings = s.events.filter((e) => e.type === "glucose" && e.time >= on(0))
            const treatments = s.events.filter((e) => e.type === "carbs" && e.value === 15)
            // a hypo (below 3.5) but not below 3.0, so 15g; still below 4 after
            // 15 minutes, so 15g more; then above 4
            expect(readings.map((e) => e.value)).to.deep.equal([3.3, 3.3])
            expect(treatments.map((e) => e.time)).to.deep.equal(readings.map((e) => e.time))
            expect(readings[1].time.valueOf() - readings[0].time.valueOf()).to.equal(15 * 60e3)
            const logged = simulate(s, s.events)
            expect(glucoseAt(logged.results, on(16, 15))).to.be.greaterThan(4)
            expect(logged.metrics.minGlucose).to.be.at.least(3)
            // the hypo and its treatment belong to the day it happens on
            for (const w of s.whatIfs) {
                expect(w.events.filter((e) => e.type === "carbs" && e.value === 15).length, w.label).to.equal(0)
                expect(w.events.filter((e) => e.type === "glucose").length, w.label).to.equal(1)
            }
        })

        it("too much background insulin: the same dose each night, 20% less in the change", () => {
            const s = scenario("too-much-background")
            expect(doses(s.events)).to.deep.equal([20, 20])
            expect(doses(whatIfEvents(s, "Less background insulin"))).to.deep.equal([16, 16])
            expect(doses(whatIfEvents(s, "Lunch as usual"))).to.deep.equal([20, 20])
            expect(20 * 0.8).to.equal(16)
        })

        it("too much background insulin: the note says that a smaller breakfast dose stops the hypo too", () => {
            // the simulation shows it, so no text may say the breakfast dose had no part
            const s = scenario("too-much-background")
            const smaller = s.events
                .filter((e) => !(e.type === "glucose" && e.time >= on(0)) && !(e.type === "carbs" && e.value === 15))
                .map((e) => e.type === "bolus" && e.time.getHours() === 8 ? { ...e, value: 4 } : e)
            expect(simulate(s, smaller).metrics.minGlucose).to.be.greaterThan(4)
            expect(s.modelNote).to.match(/smaller breakfast dose would also stop this hypo/)
            const texts = [s.story, ...s.keyPoints, ...s.quiz!.answers.map((a) => a.text + a.feedback)].join(" ")
            expect(texts).to.not.match(/finished working|breakfast/i)
        })

        it("too much background insulin: moving an injection does not add a dose the night before", () => {
            const s = scenario("too-much-background")
            const logged = simulate(s, s.events)
            const moved = s.events.map((e) =>
                e.type === "longacting" && e.time.valueOf() === on(22).valueOf() ? { ...e, time: on(21) } : e)
            const changed = simulate(s, moved)
            // the day is the same until the injection that was moved
            for (const time of [on(3), on(12), on(16, 15), on(20, 45)]) {
                expect(glucoseAt(changed.results, time), time.toTimeString())
                    .to.be.closeTo(glucoseAt(logged.results, time), 0.05)
            }
        })

        it("carb counting: the fewer carbs are counted, the longer glucose stays high", () => {
            const s = scenario("carb-counting")
            const logged = simulate(s, s.events)
            const six = simulate(s, whatIfEvents(s, "Counted a little low: 6 units"))
            const right = simulate(s, whatIfEvents(s, "The right count: 8 units"))
            expect(logged.metrics.timeBelowRange).to.equal(0)
            expect(right.metrics.timeBelowRange).to.equal(0)
            expect(six.metrics.timeInRange).to.be.greaterThan(logged.metrics.timeInRange + 10)
            expect(right.metrics.timeInRange).to.be.greaterThan(six.metrics.timeInRange + 10)
            // as the feedback says: 4 units above 10 until about 6pm, 6 units for
            // over 2 hours, 8 units in range for most of the afternoon
            expect(glucoseAt(logged.results, on(17, 45))).to.be.greaterThan(10)
            expect(glucoseAt(logged.results, on(18, 30))).to.be.lessThan(10)
            expect(glucoseAt(six.results, on(15, 30))).to.be.greaterThan(10)
            expect(glucoseAt(right.results, on(15, 30))).to.be.lessThan(10)
            expect(glucoseAt(right.results, on(18, 45))).to.be.within(3.9, 10)
        })

        it("carb counting: counting too high is a hypo before dinner, treated before the meal", () => {
            const s = scenario("carb-counting")
            const events = whatIfEvents(s, "Counted too high: 12 units")
            checkReadings(s, events, on(12))
            const readings = events.filter((e) => e.type === "glucose" && e.time >= on(12))
            const treatments = events.filter((e) => e.type === "carbs" && e.duration === 5)
            // 15g for a hypo of 3.0 or more, 20g below 3.0, 15 minutes apart
            expect(readings.map((e) => e.value)).to.deep.equal([3.4, 2.9])
            expect(treatments.map((e) => e.value)).to.deep.equal([15, 20])
            expect(treatments.map((e) => e.time)).to.deep.equal(readings.map((e) => e.time))
            const changed = simulate(s, events)
            // above 4 again when the dinner dose is taken
            const dinner = events.find((e) => e.type === "bolus" && e.time.getHours() === 19)!
            expect(glucoseAt(changed.results, dinner.time)).to.be.greaterThan(4)
            expect(changed.metrics.minGlucose).to.be.greaterThan(2.5)
            expect(changed.metrics.timeBelowRange).to.be.greaterThan(0)
        })

        it("carb counting: the same meals every time, only the lunch dose differs", () => {
            const s = scenario("carb-counting")
            const meals = (events: PatientEvent[]) =>
                events.filter((e) => e.type === "carbs" && e.duration !== 5).map((e) => e.value)
            expect(meals(s.events)).to.deep.equal([60, 80, 60])
            expect(doses(s.events, "bolus")).to.deep.equal([6, 4, 6])
            // the doses are the counted carbs at this person's 1 unit per 10 g
            for (const [label, units] of [["The right count: 8 units", 8],
                ["Counted a little low: 6 units", 6], ["Counted too high: 12 units", 12]] as const) {
                expect(meals(whatIfEvents(s, label)), label).to.deep.equal([60, 80, 60])
                expect(doses(whatIfEvents(s, label), "bolus"), label).to.deep.equal([6, units, 6])
            }
        })

        it("the evening before is 10pm by the clock, also when the clocks change", () => {
            // the last Sundays of October and March in the UK, and the days after
            for (const date of [new Date(2026, 9, 25), new Date(2026, 9, 26), new Date(2027, 2, 28), new Date(2027, 2, 29)]) {
                for (const id of ["missed-background", "too-much-background"]) {
                    const first = sortByTime(getTeachingScenarios(date).find((s) => s.id === id)!.events)[0]
                    expect([first.time.getDate(), first.time.getHours(), first.time.getMinutes()], `${id} on ${date.toDateString()}`)
                        .to.deep.equal([date.getDate() - 1, 22, 0])
                }
            }
        })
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

        it("should have as right answer the choice with the most time in range, if the simulation can show it", () => {
            for (const s of scenarios.filter((s) => s.quiz!.basis !== "course")) {
                const tir = s.quiz!.answers.map((answer) => (answer.whatIf
                    ? whatIf(s, answer.whatIf)
                    : simulate(s, s.events).metrics).timeInRange)
                const best = tir.indexOf(Math.max(...tir))
                expect(s.quiz!.answers[best].correct, `${s.id}: ${tir.map((t) => t.toFixed(0))}`)
                    .to.be.true
            }
        })
    })

    describe("scenarios the simulation cannot fully show", () => {
        const courseBased = scenarios.filter((s) => s.quiz?.basis === "course")

        it("should be alcohol and illness, and say what the simulation cannot show", () => {
            expect(courseBased.map((s) => s.id)).to.deep.equal(["alcohol", "illness"])
            for (const s of courseBased) {
                expect(s.modelNote, s.id).to.match(/cannot show/)
            }
        })

        it("alcohol: the glucose before bed is what the model shows, and the beer raises it", () => {
            const s = scenario("alcohol")
            const reading = s.events.find((e) => e.type === "glucose" && e.time.getHours() === 22)!
            const { results } = simulateEvents(s.events, new VirtualPatientUvaPadova(), new IdealCGM(), spanOf(s))
            const at22 = results.reduce((b, r) => Math.abs(r.t.valueOf() - reading.time.valueOf())
                < Math.abs(b.t.valueOf() - reading.time.valueOf()) ? r : b)
            expect(toMmolL(at22.y.Gp)).to.be.within(reading.value - 0.3, reading.value + 0.3)
            expect(simulate(s, s.events).metrics.maxGlucose).to.be.greaterThan(12)
        })

        it("alcohol: results are not to be called better or worse, and the changes drop the bedtime reading", () => {
            const s = scenario("alcohol")
            expect(s.simulationLimited).to.be.true
            // only alcohol: the other scenarios are shown by the simulation
            expect(scenarios.filter((x) => x.simulationLimited).map((x) => x.id)).to.deep.equal(["alcohol"])
            const readings = (events: PatientEvent[]) => events.filter((e) => e.type === "glucose").length
            for (const w of s.whatIfs) {
                expect(readings(w.events), w.label).to.equal(readings(s.events) - 1)
                expect(w.events.some((e) => e.type === "glucose" && e.time.getHours() === 22)).to.be.false
            }
        })

        it("illness: no day has exercise, which the simulation cannot show with illness", () => {
            const s = scenario("illness")
            for (const events of [s.events, ...s.whatIfs.map((w) => w.events)]) {
                expect(events.some((e) => e.type === "exercise")).to.be.false
            }
        })

        it("alcohol: the changes lower the first rise, but never use the full usual dose", () => {
            const s = scenario("alcohol")
            const logged = simulate(s, s.events).metrics
            for (const w of s.whatIfs) {
                expect(simulate(s, w.events).metrics.maxGlucose, w.label)
                    .to.be.lessThan(logged.maxGlucose)
                // the model would show the full dose (6 units for 60g) as best:
                // it cannot show the liver effect that makes it dangerous
                const units = w.events.filter((e) => e.type === "bolus").reduce((n, e) => n + e.value, 0)
                expect(units, w.label).to.be.at.most(3)
            }
        })

        it("illness: insulin works less well, so the usual doses leave glucose high", () => {
            const s = scenario("illness")
            expect(s.insulinSensitivity).to.equal(0.6)
            const logged = simulate(s, s.events).metrics
            expect(logged.timeAboveRange).to.be.greaterThan(80)
            expect(logged.maxGlucose).to.be.greaterThan(13)
            // with usual insulin (the same day for a well person) it is in range
            const well = simulateEvents(s.events, new VirtualPatientUvaPadova(), new IdealCGM(), spanOf(s))
            expect(computeGlucoseMetrics(well.results).timeInRange).to.be.greaterThan(85)
        })

        it("illness: adjusting doses brings glucose down, without a hypo", () => {
            const s = scenario("illness")
            const logged = simulate(s, s.events).metrics
            for (const w of s.whatIfs) {
                const m = simulate(s, w.events).metrics
                expect(m.timeInRange, w.label).to.be.greaterThan(logged.timeInRange + 15)
                expect(m.minGlucose, w.label).to.be.greaterThan(4)
            }
            expect(whatIf(s, "20% more, with corrections").timeInRange)
                .to.be.greaterThan(whatIf(s, "20% more insulin at meals").timeInRange)
        })

        it("illness: doses and corrections are at least 4 hours apart", () => {
            const s = scenario("illness")
            for (const events of [s.events, ...s.whatIfs.map((w) => w.events)]) {
                const times = [...new Set(events.filter((e) => e.type === "bolus")
                    .map((e) => e.time.valueOf()))].sort((a, b) => a - b)
                for (let i = 1; i < times.length; i++) {
                    expect((times[i] - times[i - 1]) / 3600e3).to.be.at.least(4)
                }
            }
        })

        it("illness: the doses of the 20% change are 20% more (rounded)", () => {
            const s = scenario("illness")
            const meal = (events: PatientEvent[]) => events.filter((e) => e.type === "bolus").map((e) => e.value)
            expect(meal(s.events)).to.deep.equal([6, 6, 6])
            expect(meal(s.whatIfs[0].events)).to.deep.equal([7, 7, 7])
            expect(Math.round(6 * 1.2)).to.equal(7)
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
