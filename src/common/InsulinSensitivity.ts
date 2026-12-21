/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { ParameterValues } from '../types/ParametricModule.js'

/**
 * How well insulin works for a virtual person, relative to usual (1). Below
 * 1, e.g. in illness, the same insulin lowers glucose less.
 *
 * The UVA/Padova models have no single sensitivity parameter: insulin acts
 * on glucose uptake (Vmx) and on the liver's glucose output (kp3). Both are
 * scaled, which is a simple way to show insulin working less well. It is an
 * illustration, not a fitted model of illness.
 */
export const INSULIN_PARAMETERS = ["Vmx", "kp3"] as const

/** limits for the factor of a scenario */
export const INSULIN_SENSITIVITY_RANGE = { min: 0.3, max: 1.5 }

/**
 * Scales the insulin effect parameters of a virtual person.
 *
 * @param {{ getParameterValues(), setParameterValues() }} patient - model
 * @param {number} factor - 1 is usual; below 1 insulin works less well
 * @returns {boolean} whether the model has these parameters (if not, nothing
 *      was changed)
 */
export function scaleInsulinSensitivity(patient: {
    getParameterValues(): ParameterValues
    setParameterValues(values: ParameterValues): void
}, factor: number): boolean {
    const values = patient.getParameterValues()
    const present = INSULIN_PARAMETERS.filter((name) => typeof values[name] === "number")
    if (present.length !== INSULIN_PARAMETERS.length) {
        return false
    }
    patient.setParameterValues(Object.fromEntries(
        present.map((name) => [name, <number>values[name] * factor])))
    return true
}
