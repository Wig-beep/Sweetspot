<script lang="ts">
/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { defineComponent, PropType } from 'vue'
import uniqueId from '../util/UniqueId.js'
import { TourStep } from '../util/TourSteps.js'

/** attribute of the part of the page that is marked (not a class: Vue
 *  writes the classes of an element again when they change) */
const TARGET = "data-tour-target"
/** on the page while the tour runs */
const RUNNING_CLASS = "has-tour"
/** how long a step waits for its part of the page, in ms */
const TARGET_WAIT = 5000

/**
 * A tour of the page, one step at a time. Each step is a short text in a
 * panel that stays on screen, while the part of the page it is about is
 * scrolled into view and marked. The panel does not block the page: it can
 * be used, and the tour ended, at any time. Screen readers read the first
 * step as the description of the panel, and later steps as they change;
 * focus stays on the button for the next step.
 */
export default defineComponent({
    props: {
        steps: {
            type: Array as PropType<TourStep[]>,
            required: true,
        },
    },

    emits: ["step", "close"],

    data() {
        return {
            /** the step shown, or -1 if the tour is not running */
            index: -1,
            id: uniqueId("tour"),
            /** timer of the wait for the part of the page of a step */
            timer: undefined as number | undefined,
        }
    },

    computed: {
        step(): TourStep | undefined {
            return this.steps[this.index]
        },
        isLast(): boolean {
            return this.index === this.steps.length - 1
        },
    },

    mounted() {
        document.addEventListener("keydown", this.keyPressed)
    },

    unmounted() {
        document.removeEventListener("keydown", this.keyPressed)
        this.tidy()
    },

    methods: {
        /**
         * Escape ends the tour, from its panel or when nothing has the
         * focus (in Safari, a button that was clicked does not get it). In
         * other parts of the page, Escape keeps its own meaning there (e.g.
         * closing a list or the changes on a phone).
         */
        keyPressed(event: KeyboardEvent) {
            if (event.key !== "Escape" || this.index < 0 || event.defaultPrevented) {
                return
            }
            const target = <Element | null>event.target
            const panel = <HTMLElement | undefined>this.$refs.panel
            if (!target || target === document.body || target === document.documentElement
                || panel?.contains(target)) {
                this.end()
            }
        },
        start() {
            this.show(0)
            this.$nextTick(() => (<HTMLElement>this.$refs.next)?.focus())
        },
        next() {
            if (this.isLast) {
                this.end()
            }
            else {
                this.show(this.index + 1)
            }
        },
        back() {
            if (this.index > 0) {
                this.show(this.index - 1)
            }
        },
        end() {
            if (this.index >= 0) {
                this.tidy()
                this.index = -1
                this.$emit("close")
            }
        },
        show(index: number) {
            this.index = index
            // the page may prepare the step first, e.g. try a change
            this.$emit("step", index)
            this.unmark()
            document.body.classList.add(RUNNING_CLASS)
            this.$nextTick(() => {
                // the page keeps room for the panel, which covers part of it
                const panel = <HTMLElement | undefined>this.$refs.panel
                document.documentElement.style.setProperty(
                    "--tour-height", `${panel?.offsetHeight ?? 0}px`)
                this.markWhenReady(index, Date.now() + TARGET_WAIT)
            })
        },
        /**
         * Marks the part of the page of the step as soon as it is there:
         * results appear a moment after a day is opened or changed.
         */
        markWhenReady(index: number, until: number) {
            clearTimeout(this.timer)
            if (this.index !== index || !this.step?.target) {
                return
            }
            if (!this.mark() && Date.now() < until) {
                this.timer = window.setTimeout(() => this.markWhenReady(index, until), 150)
            }
        },
        /**
         * Marks the part of the page of the step and scrolls to it.
         * @returns whether the part is there
         */
        mark(): boolean {
            const step = this.step
            let element = step?.target
                ? document.querySelector<HTMLElement>(step.target) : null
            if (element && step?.within) {
                element = element.closest<HTMLElement>(step.within)
            }
            if (!element) {
                return false
            }
            // a section that was folded away is opened
            element.querySelector<HTMLElement>(":scope > h3 > button[aria-expanded=false]")?.click()
            element.setAttribute(TARGET, "")
            const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
            element.scrollIntoView?.({ block: "start", behavior: calm ? "auto" : "smooth" })
            return true
        },
        unmark() {
            clearTimeout(this.timer)
            document.querySelectorAll(`[${TARGET}]`)
                .forEach((element) => element.removeAttribute(TARGET))
        },
        /** removes all traces of the tour from the page */
        tidy() {
            this.unmark()
            document.body.classList.remove(RUNNING_CLASS)
            document.documentElement.style.removeProperty("--tour-height")
        },
    },
})
</script>


<template>
    <section v-if="step" class="tour-panel no-print" ref="panel" role="dialog" aria-modal="false"
        :aria-labelledby="id + '-title'" :aria-describedby="id + '-text'">
        <div aria-live="polite" aria-atomic="true">
            <p class="tour-count">Tour, part {{ index + 1 }} of {{ steps.length }}</p>
            <h2 :id="id + '-title'">{{ step.title }}</h2>
            <p class="tour-text" :id="id + '-text'">{{ step.text }}</p>
        </div>
        <div class="tour-actions">
            <button type="button" class="ss-primary" ref="next" @click="next">
                {{ isLast ? "Finish" : "Next" }}
            </button>
            <button type="button" :disabled="index === 0" @click="back">Back</button>
            <button v-if="!isLast" type="button" class="ss-link-button" @click="end">End the tour</button>
        </div>
    </section>
</template>


<style>
/* the panel stays on screen: at the bottom on computers, at the top on
   phones (where the changes to try are at the bottom) */
.tour-panel {
    position: fixed;
    z-index: 20;
    left: 50%;
    bottom: 1rem;
    transform: translateX(-50%);
    width: min(34rem, calc(100% - 2rem));
    box-sizing: border-box;
    max-height: 50vh;
    overflow-y: auto;
    background-color: var(--ss-card);
    border: 2px solid var(--ss-primary-dark);
    border-top-width: 8px;
    border-radius: var(--ss-radius);
    box-shadow: 0 4px 16px rgba(33, 43, 50, 0.35);
    padding: 0.75rem 1rem 0.5rem 1rem;
}

.tour-panel .tour-count {
    margin: 0;
    font-size: 0.9rem;
    color: var(--ss-text-secondary);
}

.lt1-container .tour-panel h2 {
    font-size: 1.25rem;
    margin: 0 0 0.25rem 0;
}

.lt1-container .tour-panel .tour-text {
    margin: 0 0 0.5rem 0;
}

.tour-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
}

.lt1-container .tour-actions button:disabled {
    border-color: var(--ss-border-strong);
    color: var(--ss-text-secondary);
    cursor: default;
}

/* the part of the page the step is about */
[data-tour-target] {
    outline: 4px solid var(--ss-primary-dark);
    outline-offset: 4px;
    background-color: #fffbe0;
    scroll-margin-top: 1rem;
}

/* room to scroll all of the page above the panel */
body.has-tour .lt1-controls,
body.has-tour .lt1-results {
    padding-bottom: calc(var(--tour-height, 0px) + 2rem);
}

@media print {
    [data-tour-target] {
        outline: none;
        background-color: transparent;
    }
}

@media screen and (max-width: 879px) {
    .tour-panel {
        top: 0;
        bottom: auto;
        left: 0;
        transform: none;
        width: 100%;
        max-height: 45vh;
        border-width: 0 0 4px 0;
        border-radius: 0;
        padding: 0.5rem 0.75rem 0.25rem 0.75rem;
    }

    /* below the panel, whatever its height */
    [data-tour-target] {
        scroll-margin-top: calc(var(--tour-height, 15rem) + 0.75rem);
    }

    body.has-tour .lt1-controls,
    body.has-tour .lt1-results {
        padding-bottom: 0;
    }
}
</style>
