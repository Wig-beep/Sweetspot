/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import GuidedTour from '../../src/frontend/LT1Main/GuidedTour.vue'

const steps = [
    { title: "Welcome", text: "This is the page." },
    { title: "The part", text: "This is a part.", target: "#part" },
    { title: "The end", text: "Remember this." },
]

function mountTour() {
    document.body.innerHTML = '<div id="part"></div><div id="app"></div>'
    return mount(GuidedTour, { props: { steps }, attachTo: "#app" })
}

describe("GuidedTour", () => {
    afterEach(() => vi.useRealTimers())

    it("shows nothing until it is started", () => {
        expect(mountTour().find(".tour-panel").exists()).toBe(false)
    })

    it("goes through the steps, and says which step it is", async () => {
        const wrapper = mountTour()
        wrapper.vm.start()
        await wrapper.vm.$nextTick()
        const panel = wrapper.find(".tour-panel")
        expect(panel.attributes("role")).toBe("dialog")
        expect(panel.attributes("aria-modal")).toBe("false")
        expect(panel.attributes("aria-labelledby")).toBe(wrapper.find("h2").attributes("id"))
        expect(wrapper.find(".tour-count").text()).toBe("Tour: step 1 of 3")
        expect(wrapper.find("h2").text()).toBe("Welcome")
        // the text of a step is announced
        expect(wrapper.find("[aria-live=polite]").text()).toContain("This is the page.")
        const [next, back] = wrapper.findAll("button")
        expect(next.text()).toBe("Next")
        expect(back.attributes("disabled")).toBeDefined()

        await next.trigger("click")
        expect(wrapper.find("h2").text()).toBe("The part")
        await wrapper.findAll("button")[1].trigger("click")
        expect(wrapper.find("h2").text()).toBe("Welcome")
        expect(wrapper.emitted("step")).toEqual([[0], [1], [0]])
    })

    it("marks the part of the page a step is about, and only that", async () => {
        vi.useFakeTimers()
        const wrapper = mountTour()
        wrapper.vm.start()
        await wrapper.vm.$nextTick()
        await wrapper.findAll("button")[0].trigger("click")
        vi.runAllTimers()
        expect(document.getElementById("part")!.classList.contains("tour-target")).toBe(true)
        await wrapper.findAll("button")[0].trigger("click")
        vi.runAllTimers()
        expect(document.querySelector(".tour-target")).toBeNull()
    })

    it("ends on the last step, with Escape or with the link, and tidies up", async () => {
        vi.useFakeTimers()
        const wrapper = mountTour()
        wrapper.vm.start()
        await wrapper.vm.$nextTick()
        await wrapper.findAll("button")[0].trigger("click")
        vi.runAllTimers()
        // wherever the focus is
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
        await wrapper.vm.$nextTick()
        expect(wrapper.find(".tour-panel").exists()).toBe(false)
        expect(document.querySelector(".tour-target")).toBeNull()
        expect(wrapper.emitted("close")).toHaveLength(1)

        wrapper.vm.start()
        await wrapper.vm.$nextTick()
        await wrapper.findAll("button")[0].trigger("click")
        await wrapper.findAll("button")[0].trigger("click")
        const last = wrapper.findAll("button")
        expect(last[0].text()).toBe("Finish")
        // nothing to end early on the last step
        expect(last).toHaveLength(2)
        await last[0].trigger("click")
        expect(wrapper.find(".tour-panel").exists()).toBe(false)
        expect(wrapper.emitted("close")).toHaveLength(2)
    })
})
