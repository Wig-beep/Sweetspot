/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { expect } from 'chai'
import { EXERCISE_NOT_SHOWN, scaleInsulinSensitivity } from '../../src/common/InsulinSensitivity.js'
import { simulateEvents } from '../../src/common/SimulateEvents.js'
import {
    ModuleLoader,
    moduleSpec,
    requestKey,
    SimulationRequest,
    simulateRequest
} from '../../src/common/SimulationRequest.js'
import UvaPadova from '../../src/core/models/UvaPadova_T1DMS.js'
import IdealCGM from '../../src/core/sensors/IdealCGM.js'
import Breton2008 from '../../src/core/sensors/Breton2008.js'
import PatientEvent from '../../src/types/PatientEvent.js'

const at = (h: number, m = 0) => new Date(2026, 9, 5, h, m)

const events: PatientEvent[] = [
    { time: at(7), type: "longacting", value: 14, insulin: "glargine" },
    { time: at(8), type: "bolus", value: 5 },
    { time: at(8), type: "carbs", value: 50 },
    { time: at(12), type: "glucose", value: 6 },
]

const load: ModuleLoader = async (type) => type === "patient" ? UvaPadova : IdealCGM

describe("SimulationRequest", () => {

    it("should simulate as with the original virtual person", async () => {
        const patient = new UvaPadova({})
        patient.setParameterValues({ BW: 85 })
        const sensor = new IdealCGM({})
        const request: SimulationRequest = {
            events,
            patient: moduleSpec("UvaPadova_T1DMS", patient),
            sensor: moduleSpec("IdealCGM", sensor),
            options: {},
            withExercise: false,
        }
        const { results } = await simulateRequest(request, load)
        const expected = simulateEvents(events, patient, sensor).results
        expect(results.length).to.equal(expected.length)
        expect(results.map((r) => r.y.Gp)).to.deep.equal(expected.map((r) => r.y.Gp))
        expect(results.at(-1)!.log?.IOB).to.be.a("number")
    })

    it("should take the days before a change from the original day", async () => {
        const patient = new UvaPadova({})
        const sensor = new IdealCGM({})
        const original: PatientEvent[] = [
            { time: at(8), type: "glucose", value: 5.6 },
            { time: at(22), type: "longacting", value: 16, insulin: "glargine" },
        ]
        // a second injection in the morning: without the original day it
        // would be assumed on the day before too, and act from the start
        const change: PatientEvent[] = [...original,
            { time: at(9), type: "longacting", value: 16, insulin: "glargine" }]
        const request: SimulationRequest = {
            events: change,
            patient: moduleSpec("UvaPadova_T1DMS", patient),
            sensor: moduleSpec("IdealCGM", sensor),
            options: {},
            withExercise: false,
            history: original,
        }
        const first = async (r: SimulationRequest) =>
            (await simulateRequest(r, load)).results[0].c.iir
        const rate = 16 / ((26 + 23 - 3) / 2)
        expect(await first(request)).to.be.closeTo(rate, 1e-9)
        expect(await first({ ...request, history: undefined })).to.be.closeTo(2 * rate, 1e-9)
        // a change and its original day are different requests
        expect(requestKey(request)).to.not.equal(requestKey({ ...request, history: undefined }))
    })

    it("should give different keys for different virtual people", () => {
        const request = (BW: number): SimulationRequest => {
            const patient = new UvaPadova({})
            patient.setParameterValues({ BW })
            return {
                events,
                patient: moduleSpec("UvaPadova_T1DMS", patient),
                sensor: moduleSpec("IdealCGM", new IdealCGM({})),
                options: { t0: at(7), tmax: at(18) },
                withExercise: false,
            }
        }
        expect(requestKey(request(70))).to.equal(requestKey(request(70)))
        expect(requestKey(request(70))).not.to.equal(requestKey(request(85)))
    })

    it("should refuse periods of more than 4 days, e.g. from a mistyped year", async () => {
        const request: SimulationRequest = {
            events: [
                { time: at(8), type: "bolus", value: 5 },
                { time: new Date(2027, 9, 5, 8), type: "bolus", value: 5 },
            ],
            patient: moduleSpec("UvaPadova_T1DMS", new UvaPadova({})),
            sensor: moduleSpec("IdealCGM", new IdealCGM({})),
            options: {},
            withExercise: false,
        }
        let error: Error | undefined
        const started = Date.now()
        await simulateRequest(request, load).catch((e) => { error = e })
        expect(error?.message).to.match(/longer than 4 days/)
        expect(Date.now() - started).to.be.below(2000)
    })

    it("should use the sensor settings the app used before (Breton 2008 defaults)", () => {
        // the app sends { model: "Breton2008", parameters: {} }: defaults
        expect(new Breton2008().getParameterValues()).to.deep.equal({
            PACF: 0.7, alpha: 1, beta: 0, max: 1000, min: 0, resolution: 0, samplingTime: 5,
        })
    })

    describe("insulin sensitivity", () => {
        const request = (insulinSensitivity?: number): SimulationRequest => ({
            events,
            patient: moduleSpec("UvaPadova_T1DMS", new UvaPadova({})),
            sensor: moduleSpec("IdealCGM", new IdealCGM({})),
            options: {},
            withExercise: false,
            ...(insulinSensitivity !== undefined ? { insulinSensitivity } : {}),
        })

        it("should simulate the virtual person with insulin working less well", async () => {
            const usual = await simulateRequest(request(), load)
            const unwell = await simulateRequest(request(0.6), load)
            const direct = new UvaPadova({})
            scaleInsulinSensitivity(direct, 0.6)
            const expected = simulateEvents(events, direct, new IdealCGM({})).results
            expect(unwell.results.map((r) => r.y.Gp)).to.deep.equal(expected.map((r) => r.y.Gp))
            // the same dose lowers glucose less
            const lowest = (r: typeof usual) => Math.min(...r.results.map((x) => x.y.Gp))
            expect(lowest(unwell)).to.be.greaterThan(lowest(usual))
        })

        it("should treat 1 and nothing alike, but give other values other keys", async () => {
            const a = await simulateRequest(request(1), load)
            const b = await simulateRequest(request(), load)
            expect(a.results.map((r) => r.y.Gp)).to.deep.equal(b.results.map((r) => r.y.Gp))
            expect(requestKey(request(0.6))).not.to.equal(requestKey(request()))
        })

        it("should refuse exercise, which would be simulated with a usual person", async () => {
            const withExercise = (insulinSensitivity?: number): SimulationRequest => ({
                ...request(insulinSensitivity),
                events: [...events, { time: new Date(events[0].time.valueOf() + 3600e3),
                    type: "exercise", value: 30, duration: 20 }],
                withExercise: true,
            })
            let error: Error | undefined
            await simulateRequest(withExercise(0.6), load).catch((e) => { error = e })
            expect(error?.message).to.equal(EXERCISE_NOT_SHOWN)
            // as usual, or 1: exercise is simulated
            expect((await simulateRequest(withExercise(), load)).usedExerciseModel).to.be.true
            expect((await simulateRequest(withExercise(1), load)).usedExerciseModel).to.be.true
        })

        it("should refuse a model that cannot show it, instead of showing a usual person", async () => {
            class Plain { getParameterValues() { return {} } setParameterValues() { } }
            let error: Error | undefined
            await simulateRequest(request(0.6), async (type) => type === "patient" ? <any>Plain : IdealCGM)
                .catch((e) => { error = e })
            expect(error?.message).to.match(/cannot show insulin working less well/)
        })
    })
})
