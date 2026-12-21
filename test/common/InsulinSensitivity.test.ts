/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { expect } from 'chai'
import { scaleInsulinSensitivity } from '../../src/common/InsulinSensitivity.js'
import { ParameterValues } from '../../src/types/ParametricModule.js'
import UvaPadova from '../../src/core/models/UvaPadova_T1DMS.js'

/** a model without the insulin effect parameters */
class OtherModel {
    values: ParameterValues = { BW: 70 }
    getParameterValues() { return this.values }
    setParameterValues(values: ParameterValues) { this.values = { ...this.values, ...values } }
}

describe("scaleInsulinSensitivity", () => {
    it("should scale the insulin effect on glucose uptake and on the liver", () => {
        const patient = new UvaPadova({})
        // a copy: the model gives its own values object
        const before = JSON.parse(JSON.stringify(patient.getParameterValues()))
        expect(scaleInsulinSensitivity(patient, 0.6)).to.be.true
        const after = patient.getParameterValues()
        expect(after.Vmx).to.be.closeTo(<number>before.Vmx * 0.6, 1e-12)
        expect(after.kp3).to.be.closeTo(<number>before.kp3 * 0.6, 1e-12)
        // nothing else changes
        expect(after.BW).to.equal(before.BW)
        expect(after.kp1).to.equal(before.kp1)
    })

    it("should say so, and change nothing, for a model without these parameters", () => {
        const patient = new OtherModel()
        expect(scaleInsulinSensitivity(patient, 0.6)).to.be.false
        expect(patient.getParameterValues()).to.deep.equal({ BW: 70 })
    })
})
