/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { SimulatorOptions } from '../core/Simulator.js'
import Patient from '../types/Patient.js'
import PatientEvent from '../types/PatientEvent.js'
import { ParameterValues } from '../types/ParametricModule.js'
import Sensor from '../types/Sensor.js'
import { EventSimulation, simulateEvents } from './SimulateEvents.js'
import {
    changesInsulinEffect,
    EXERCISE_NOT_SHOWN,
    scaleInsulinSensitivity
} from './InsulinSensitivity.js'

/**
 * A module (virtual person or sensor) described by its model id and
 * parameter values, as in saved parameter files, so that it can be sent to
 * a background thread and created again there.
 */
export declare type ModuleSpec = {
    /** model id, i.e. the file name in src/core/models or src/core/sensors */
    model: string
    parameters: ParameterValues
}

/** everything needed to simulate a day of logged events */
export declare type SimulationRequest = {
    events: PatientEvent[]
    patient: ModuleSpec
    sensor: ModuleSpec
    options: Partial<SimulatorOptions>
    /** see simulateEvents */
    withExercise: boolean
    /**
     * how well insulin works for the virtual person, 1 being usual (a
     * scenario of illness sets less); see InsulinSensitivity
     */
    insulinSensitivity?: number
    /**
     * the original day, if the events are a change to it: the background
     * insulin of the days before is that of the original day
     */
    history?: PatientEvent[]
}

/** loads the class of a module by its type and model id */
export declare type ModuleLoader = (type: "patient" | "sensor", model: string) =>
    Promise<new (parameters: ParameterValues) => unknown>

/**
 * Returns the description of a module with the given model id; the
 * parameters are copied as in a saved parameter file.
 */
export function moduleSpec(model: string,
    module: { getParameterValues(): ParameterValues }): ModuleSpec {
    return { model, parameters: JSON.parse(JSON.stringify(module.getParameterValues())) }
}

/**
 * Simulates a request: creates the virtual person and sensor again from
 * their descriptions and simulates the events.
 */
export async function simulateRequest(request: SimulationRequest,
    load: ModuleLoader): Promise<EventSimulation> {
    const Patient_ = await load("patient", request.patient.model)
    const Sensor_ = await load("sensor", request.sensor.model)
    const patient = <Patient>new Patient_(request.patient.parameters)
    const changed = changesInsulinEffect(request.insulinSensitivity)
    if (changed && !scaleInsulinSensitivity(patient, request.insulinSensitivity!)) {
        throw new Error("This virtual person's model cannot show insulin working less well")
    }
    const simulation = simulateEvents(request.events,
        patient,
        <Sensor>new Sensor_(request.sensor.parameters),
        request.options, undefined, request.withExercise, request.history)
    if (changed && simulation.usedExerciseModel) {
        // never show the exercise model's person as the one who is unwell
        throw new Error(EXERCISE_NOT_SHOWN)
    }
    return simulation
}

/**
 * Returns a key identifying a request: requests with the same key simulate
 * the same day with the same virtual person (apart from sensor noise).
 */
export function requestKey(request: SimulationRequest): string {
    return JSON.stringify(request)
}
