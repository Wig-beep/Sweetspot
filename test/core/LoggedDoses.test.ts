/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { expect } from 'chai'
import Simulator from '../../src/core/Simulator.js'
import StaticInsulinPump from '../../src/core/actuators/StaticInsulinPump.js'
import LoggedDoses from '../../src/core/controllers/LoggedDoses.js'
import VirtualPatientUvaPadova from '../../src/core/models/UvaPadova_T1DMS.js'
import IdealCGM from '../../src/core/sensors/IdealCGM.js'
import PatientEvent from '../../src/types/PatientEvent.js'

const at = (h: number, m: number) => new Date(2026, 9, 5, h, m)

describe("LoggedDoses", () => {

    describe("#update", () => {
        const controller = new LoggedDoses()
        // deliberately unsorted
        controller.setEvents([
            { time: at(12, 0), type: "basal", value: 0.5 },
            { time: at(8, 0), type: "bolus", value: 4 },
            { time: at(6, 0), type: "basal", value: 0.8 },
            { time: at(6, 0), type: "bolus", value: 2 },
            { time: at(9, 0), type: "carbs", value: 50 },
            { time: at(10, 0), type: "glucose", value: 7.5 },
        ])

        it("should hold the basal rate of the latest reading", () => {
            controller.reset(at(7, 0))
            controller.update(at(7, 0), {})
            expect(controller.getOutput().iir).to.equal(0.8)
            controller.update(at(8, 30), {})
            expect(controller.getOutput().iir).to.equal(0.8)
            controller.update(at(12, 30), {})
            expect(controller.getOutput().iir).to.equal(0.5)
        })

        it("should not give boluses logged before the start", () => {
            controller.reset(at(7, 0))
            controller.update(at(7, 0), {})
            expect(controller.getOutput().ibolus).to.equal(0)
        })

        it("should give a bolus once, even if no update hits its time", () => {
            controller.reset(at(7, 0))
            controller.update(at(7, 58), {})
            expect(controller.getOutput().ibolus).to.equal(0)
            controller.update(at(8, 3), {})
            expect(controller.getOutput().ibolus).to.equal(4)
            controller.update(at(8, 8), {})
            expect(controller.getOutput().ibolus).to.equal(0)
        })

        it("should request an update at the next logged dose only", () => {
            controller.reset(at(7, 0))
            expect(controller.getNextUpdateTime(at(7, 0))).to.deep.equal(at(8, 0))
            expect(controller.getNextUpdateTime(at(8, 0))).to.deep.equal(at(12, 0))
            expect(controller.getNextUpdateTime(at(13, 0))).to.be.undefined
        })

        it("should report insulin on board of the boluses given", () => {
            controller.reset(at(7, 0))
            controller.update(at(7, 30), {})
            // the bolus at 6:00 was before the start and is not given
            expect(controller.getInternals().IOB).to.equal(0)
            controller.update(at(8, 0), {})
            expect(controller.getInternals().IOB).to.be.closeTo(4, 1e-9)
            controller.update(at(10, 0), {})
            const later = controller.getInternals().IOB!
            expect(later).to.be.above(0).and.below(4)
            controller.update(at(13, 0), {})
            expect(controller.getInternals().IOB).to.equal(0)
        })
    })

    describe("#update with long-acting insulin", () => {
        const controller = new LoggedDoses()
        controller.setEvents([
            { time: at(8, 0), type: "basal", value: 0.5 },
            { time: at(22, 0), type: "longacting", value: 24, insulin: "glargine" },
        ])

        it("should start with long-acting insulin on board", () => {
            controller.reset(at(7, 0))
            controller.update(at(7, 0), {})
            // assumed injection of the previous day is on its plateau
            const plateau = 24 / ((26 + 23 - 3) / 2)
            expect(controller.getOutput().iir).to.be.closeTo(plateau, 1e-9)
        })

        it("should add long-acting release to the basal rate", () => {
            controller.reset(at(7, 0))
            controller.update(at(9, 0), {})
            const plateau = 24 / ((26 + 23 - 3) / 2)
            expect(controller.getOutput().iir).to.be.closeTo(0.5 + plateau, 1e-9)
        })

        it("should request an update at the injection", () => {
            controller.reset(at(7, 0))
            expect(controller.getNextUpdateTime(at(9, 0))).to.deep.equal(at(22, 0))
        })

        it("should not assume an injection inside the simulated period", () => {
            // a day that starts at bedtime, with the injection of that night
            // missing from the data: only the injections of earlier days are
            // assumed, so the missing dose is missing here too
            const plateau = 24 / ((26 + 23 - 3) / 2)
            const nextNight = new Date(at(22, 0).valueOf() + 24 * 3600e3)
            const morning = new Date(at(22, 0).valueOf() + 5 * 3600e3)

            const missed = new LoggedDoses()
            missed.setEvents([
                { time: nextNight, type: "longacting", value: 24, insulin: "glargine" },
            ])
            missed.reset(at(22, 0))
            missed.update(morning, {})
            expect(missed.getOutput().iir).to.equal(0)

            // the same day with the dose taken: it releases on its plateau
            const taken = new LoggedDoses()
            taken.setEvents([
                { time: at(22, 0), type: "longacting", value: 24, insulin: "glargine" },
                { time: nextNight, type: "longacting", value: 24, insulin: "glargine" },
            ])
            taken.reset(at(22, 0))
            taken.update(morning, {})
            expect(taken.getOutput().iir).to.be.closeTo(plateau, 1e-9)
        })

        it("should take the earlier days from the original day when a change is replayed", () => {
            // the change adds an injection in the morning: it is not assumed on
            // the days before, which stay those of the original day
            const plateau = 24 / ((26 + 23 - 3) / 2)
            const original: PatientEvent[] = [
                { time: at(22, 0), type: "longacting", value: 24, insulin: "glargine" },
            ]
            const change: PatientEvent[] = [
                { time: at(10, 0), type: "longacting", value: 24, insulin: "glargine" },
                ...original,
            ]
            const replayed = new LoggedDoses()
            replayed.setEvents(change, original)
            replayed.reset(at(7, 0))
            replayed.update(at(9, 0), {})
            expect(replayed.getOutput().iir).to.be.closeTo(plateau, 1e-9)
            // without the original day, the morning injection is assumed on
            // the day before as well, and acts already
            const alone = new LoggedDoses()
            alone.setEvents(change)
            alone.reset(at(7, 0))
            alone.update(at(9, 0), {})
            expect(alone.getOutput().iir).to.be.closeTo(2 * plateau, 1e-9)
        })

        it("should give the same insulin on a day that starts before the injection", () => {
            // the usual case is unchanged: the assumed injections are all
            // before the start of the day
            const usual = new LoggedDoses()
            usual.setEvents([
                { time: at(22, 0), type: "longacting", value: 24, insulin: "glargine" },
            ])
            usual.reset(at(7, 0))
            usual.update(at(7, 0), {})
            const plateau = 24 / ((26 + 23 - 3) / 2)
            expect(usual.getOutput().iir).to.be.closeTo(plateau, 1e-9)
        })
    })

    describe("in Simulator", () => {
        it("should deliver every logged bolus off the time grid", () => {
            const events: PatientEvent[] = [
                { time: at(0, 0), type: "basal", value: 0.8 },
                { time: at(7, 32), type: "bolus", value: 5 },
                { time: at(15, 7), type: "bolus", value: 2 },
            ]
            const controller = new LoggedDoses()
            controller.setEvents(events)

            const sim = new Simulator()
            sim.setPatient(new VirtualPatientUvaPadova())
            sim.setController(controller)
            sim.setSensor(new IdealCGM())
            sim.setActuator(new StaticInsulinPump())
            sim.setOptions({ t0: at(0, 0), tmax: at(23, 55), dt: 5 })
            const results = sim.runSimulation()

            const boluses = results
                .filter((r) => (r.c.ibolus ?? 0) > 0)
                .map((r) => [r.t.valueOf(), r.c.ibolus])
            expect(boluses).to.deep.equal([
                [at(7, 32).valueOf(), 5],
                [at(15, 7).valueOf(), 2],
            ])
        })
    })
})
