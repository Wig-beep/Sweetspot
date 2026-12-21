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
        // the first step is read with the name of the panel
        expect(panel.attributes("aria-describedby")).toBe(wrapper.find(".tour-text").attributes("id"))
        expect(document.body.classList.contains("has-tour")).toBe(true)
        expect(wrapper.find(".tour-count").text()).toBe("Tour, part 1 of 3")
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
        await wrapper.vm.$nextTick()
        expect(document.getElementById("part")!.hasAttribute("data-tour-target")).toBe(true)
        await wrapper.findAll("button")[0].trigger("click")
        await wrapper.vm.$nextTick()
        vi.runAllTimers()
        expect(document.querySelector("[data-tour-target]")).toBeNull()
    })

    it("waits for a part of the page that is not there yet, and opens it if it is folded away", async () => {
        vi.useFakeTimers()
        const wrapper = mountTour()
        document.getElementById("part")!.remove()
        wrapper.vm.start()
        await wrapper.vm.$nextTick()
        await wrapper.findAll("button")[0].trigger("click")
        await wrapper.vm.$nextTick()
        vi.advanceTimersByTime(1000)
        expect(document.querySelector("[data-tour-target]")).toBeNull()
        // the part appears later (results of a simulation)
        const part = document.createElement("div")
        part.id = "part"
        part.innerHTML = '<h3><button aria-expanded="false">Chart</button></h3>'
        const opened = vi.fn()
        part.querySelector("button")!.addEventListener("click", opened)
        document.body.append(part)
        vi.advanceTimersByTime(200)
        expect(part.hasAttribute("data-tour-target")).toBe(true)
        expect(opened).toHaveBeenCalledOnce()
        // a step that was left does not mark its part later
        part.removeAttribute("data-tour-target")
        await wrapper.findAll("button")[1].trigger("click")
        await wrapper.vm.$nextTick()
        vi.advanceTimersByTime(6000)
        expect(document.querySelector("[data-tour-target]")).toBeNull()
    })

    it("ends on the last step, with Escape or with the link, and tidies up", async () => {
        vi.useFakeTimers()
        const wrapper = mountTour()
        wrapper.vm.start()
        await wrapper.vm.$nextTick()
        await wrapper.findAll("button")[0].trigger("click")
        await wrapper.vm.$nextTick()
        // Escape in another part of the page keeps its meaning there
        document.getElementById("part")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
        await wrapper.vm.$nextTick()
        expect(wrapper.find(".tour-panel").exists()).toBe(true)
        // in the panel, or with the focus nowhere, it ends the tour
        document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
        await wrapper.vm.$nextTick()
        expect(wrapper.find(".tour-panel").exists()).toBe(false)
        expect(document.querySelector("[data-tour-target]")).toBeNull()
        expect(document.body.classList.contains("has-tour")).toBe(false)
        expect(wrapper.emitted("close")).toHaveLength(1)

        wrapper.vm.start()
        await wrapper.vm.$nextTick()
        await wrapper.findAll("button")[0].trigger("keydown", { key: "Escape" })
        expect(wrapper.find(".tour-panel").exists()).toBe(false)
        expect(wrapper.emitted("close")).toHaveLength(2)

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
        expect(wrapper.emitted("close")).toHaveLength(3)
    })
})
