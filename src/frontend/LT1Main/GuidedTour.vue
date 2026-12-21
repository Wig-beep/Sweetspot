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

const TARGET_CLASS = "tour-target"

/**
 * A tour of the page, one step at a time. Each step is a short text in a
 * panel that stays on screen, while the part of the page it is about is
 * scrolled into view and marked. The panel does not block the page: it can
 * be used, and the tour ended, at any time. The text of each step is
 * announced by screen readers; focus stays on the button for the next step.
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
        // Escape ends the tour wherever the focus is (in Safari, a button
        // that was clicked does not have it)
        document.addEventListener("keydown", this.keyPressed)
    },

    unmounted() {
        document.removeEventListener("keydown", this.keyPressed)
        this.unmark()
    },

    methods: {
        keyPressed(event: KeyboardEvent) {
            if (event.key === "Escape" && this.index >= 0) {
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
                this.unmark()
                this.index = -1
                this.$emit("close")
            }
        },
        show(index: number) {
            this.index = index
            // the page may prepare the step first, e.g. open a scenario
            this.$emit("step", index)
            this.unmark()
            // then mark the part once the page has changed
            setTimeout(() => {
                if (this.index === index) {
                    this.mark()
                }
            }, 350)
        },
        /** marks the part of the page of the step and scrolls to it */
        mark() {
            this.unmark()
            const step = this.step
            if (!step?.target) {
                return
            }
            let element = document.querySelector<HTMLElement>(step.target)
            if (element && step.within) {
                element = element.closest<HTMLElement>(step.within)
            }
            if (!element) {
                return
            }
            element.classList.add(TARGET_CLASS)
            const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
            element.scrollIntoView?.({ block: "start", behavior: calm ? "auto" : "smooth" })
        },
        unmark() {
            document.querySelectorAll("." + TARGET_CLASS)
                .forEach((element) => element.classList.remove(TARGET_CLASS))
        },
    },
})
</script>


<template>
    <section v-if="step" class="tour-panel no-print" role="dialog" aria-modal="false"
        :aria-labelledby="id + '-title'">
        <div aria-live="polite" aria-atomic="true">
            <p class="tour-count">Tour: step {{ index + 1 }} of {{ steps.length }}</p>
            <h2 :id="id + '-title'">{{ step.title }}</h2>
            <p class="tour-text">{{ step.text }}</p>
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
    max-height: 60vh;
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
.tour-target {
    outline: 4px solid var(--ss-primary-dark);
    outline-offset: 4px;
    background-color: #fffbe0;
    scroll-margin-top: 1rem;
    scroll-margin-bottom: 14rem;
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

    .tour-target {
        scroll-margin-top: 15rem;
    }
}
</style>
