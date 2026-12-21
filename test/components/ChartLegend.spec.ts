/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ChartLegend from '../../src/frontend/LT1Main/ChartLegend.vue'

const symbol = "data:image/png;base64,AAAA"
const lines = [
    { index: 2, text: "Original quick-acting insulin on board (units)", shown: true, toggles: true, symbol },
    { index: 3, text: "1 correction, then wait", shown: false, toggles: true, symbol },
    { index: -1, text: "Target range 3.9–10.0", shown: true, toggles: false, symbol },
]
const keys = [{ text: "High (above 10)", color: "rgb(90, 150, 250)" }]

describe("ChartLegend", () => {
    it("lists the colours and the lines, with lines as buttons that say whether they are shown", () => {
        const wrapper = mount(ChartLegend, { props: { lines, keys } })
        expect(wrapper.find("ul").attributes("aria-label")).toBe("Legend")
        expect(wrapper.findAll("li").map((li) => li.text())).toEqual([
            "High (above 10)", "Line:Original insulin on board",
            "Line:1 correction, then wait(hidden)", "Target range 3.9–10.0"])
        const buttons = wrapper.findAll("button")
        expect(buttons.map((b) => b.attributes("aria-pressed"))).toEqual(["true", "false"])
        expect(buttons.map((b) => b.attributes("type"))).toEqual(["button", "button"])
        expect(buttons[1].classes()).toContain("is-hidden")
        // the symbols are decoration: the names say it
        for (const img of wrapper.findAll("img")) {
            expect(img.attributes("alt")).toBe("")
        }
    })

    it("asks the chart to show or hide a line, and to point it out", async () => {
        const wrapper = mount(ChartLegend, { props: { lines } })
        const button = wrapper.findAll("button")[1]
        await button.trigger("click")
        expect(wrapper.emitted("toggle")).toEqual([[3]])
        await button.trigger("focus")
        await button.trigger("blur")
        expect(wrapper.emitted("hover")).toEqual([[3], [null]])
    })

    it("explains the buttons only when there are lines to hide", () => {
        expect(mount(ChartLegend, { props: { lines } }).find(".legend-hint").text())
            .toBe("Select a line in the legend to hide or show it.")
        expect(mount(ChartLegend, { props: { lines: [lines[2]] } }).find(".legend-hint").exists()).toBe(false)
    })

    it("is not there without entries", () => {
        expect(mount(ChartLegend, { props: { lines: [] } }).find(".chart-legend").exists()).toBe(false)
    })
})
