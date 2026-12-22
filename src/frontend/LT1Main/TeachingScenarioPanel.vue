<script lang="ts">
/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { defineComponent, PropType } from 'vue'
import { TeachingScenario, WhatIf } from '../../common/TeachingScenarios.js'
import ScenarioQuiz from './ScenarioQuiz.vue'

/**
 * small line drawings for the scenarios (paths in a 24 by 24 box); they are
 * decoration only, the titles say the same
 */
const ICONS: Record<string, string> = {
    "bolus-timing": "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18",
    "stacking": "M12 4l8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4",
    "high-fat-meal": "M4 6c5-2 11-2 16 0L12 21zM9 9h.01M14 10h.01M12 14h.01",
    "exercise": "M3 12h4l3-7 4 14 3-7h4",
    "hypo-treatment": "M4 7l6 6 4-4 6 8M20 11v6h-6",
    "alcohol": "M7 3h10l-1 7a4 4 0 0 1-8 0zM12 14v6M8 21h8",
    "illness": "M12 4a2 2 0 0 1 2 2v8a4 4 0 1 1-4 0V6a2 2 0 0 1 2-2zM12 10v6",
    // a moon with a crossed-out injection: the dose missed at night
    "missed-background": "M20 14a8 8 0 1 1-9-10 7 7 0 0 0 9 10zM5 5l14 14",
    // a full syringe barrel: more background insulin than is needed
    "too-much-background": "M3 12h4m0-3v6h8V9zM15 12h3M18 9l3 3-3 3",
    // a plate with a question mark: how many carbs are on it
    "carb-counting": "M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0zM10 10a2 2 0 1 1 2 2v1M12 16h.01",
}
/** for scenarios from educators: a page */
const DEFAULT_ICON = "M6 4h9l3 3v13H6zM9 10h6M9 14h6"

export default defineComponent({
    components: { ScenarioQuiz },

    props: {
        scenarios: {
            type: Array as PropType<TeachingScenario[]>,
            required: true,
        },
        /** id of the loaded scenario, or null */
        activeId: {
            type: String as PropType<string | null>,
            default: null,
        },
        /** name of the change that is shown on the charts, or null */
        activeWhatIf: {
            type: String as PropType<string | null>,
            default: null,
        },
    },

    emits: ["load", "whatIf", "showOriginal"],

    data() {
        return {
            /** whether the changes to try are open (phones only, see below) */
            sheetOpen: false,
            /** whether the whole note on the simulation is shown (phones) */
            noteOpen: false,
        }
    },

    computed: {
        /**
         * how well insulin works in the scenario, in percent, if it is not
         * as usual
         */
        insulinEffect(): number | null {
            const factor = this.active?.insulinSensitivity
            return factor !== undefined && factor !== 1 ? Math.round(factor * 100) : null
        },
        active(): TeachingScenario | undefined {
            return this.scenarios.find((s) => s.id === this.activeId)
        },
        /**
         * the note on the simulation: its first sentence, and the rest,
         * which phones show on request
         */
        noteParts(): { first: string, rest: string } {
            const note = (this.active?.modelNote ?? "").trim()
            const match = note.match(/^(.*?[.!?])\s+(.+)$/s)
            return match ? { first: match[1], rest: match[2] } : { first: note, rest: "" }
        },
        /** whether the note says what the simulation cannot show: a warning */
        noteIsWarning(): boolean {
            const active = this.active
            return !!active && (active.simulationLimited === true
                || active.quiz?.basis === "course" || this.insulinEffect !== null)
        },
    },

    watch: {
        /** makes room at the bottom of the page for the sheet on phones */
        active: {
            immediate: true,
            handler(active: TeachingScenario | undefined) {
                document.body.classList.toggle("has-whatif-sheet", !!active)
                this.noteOpen = false
            },
        },
    },

    unmounted() {
        document.body.classList.remove("has-whatif-sheet")
    },

    methods: {
        choose(scenario: TeachingScenario) {
            this.$emit("load", scenario)
        },
        /**
         * a click anywhere on the card of a scenario chooses it (the radio
         * button and its label do so themselves)
         */
        cardClicked(event: MouseEvent, scenario: TeachingScenario) {
            if (scenario.id !== this.activeId
                && !(<HTMLElement>event.target).closest("input, label")) {
                this.choose(scenario)
            }
        },
        icon(scenario: TeachingScenario): string {
            return (!scenario.shared && ICONS[scenario.id]) || DEFAULT_ICON
        },
        tryWhatIf(whatIf: WhatIf) {
            this.$emit("whatIf", whatIf)
            // on phones, the sheet closes so that the charts can be seen;
            // focus stays on the sheet rather than on the hidden button
            if (this.sheetOpen) {
                this.sheetOpen = false
                this.$nextTick(() => (<HTMLElement>this.$refs.sheetToggle)?.focus())
            }
        },
        /** shows a quiz answer: a what-if, or the original day */
        showAnswer(label: string | undefined) {
            const whatIf = this.active?.whatIfs.find((w) => w.label === label)
            if (whatIf) {
                this.tryWhatIf(whatIf)
            }
            else {
                this.$emit("showOriginal")
            }
        },
        closeSheet() {
            if (this.sheetOpen) {
                this.sheetOpen = false;
                (<HTMLElement>this.$refs.sheetToggle)?.focus()
            }
        },
    },
})
</script>


<template>
    <div class="teaching-scenarios">
        <!-- radios rather than a drop-down: titles wrap instead of being cut
             off, and all choices are visible (NHS design system guidance) -->
        <fieldset class="scenario-choice" aria-describedby="scenarioHint">
            <legend>Practice scenario</legend>
            <p class="ss-hint" id="scenarioHint">
                Each scenario is a day in the life of a made-up person who
                takes insulin injections. Try different choices and see what
                happens.
            </p>
            <!-- cards, which are still radio buttons: the title is the name,
                 what you will learn its description -->
            <div class="ss-radio scenario-option" v-for="scenario in scenarios" :key="scenario.id"
                :class="{ selected: scenario.id === activeId }"
                @click="cardClicked($event, scenario)">
                <input type="radio" name="scenario"
                    :id="'scenario-' + scenario.id" :value="scenario.id"
                    :checked="scenario.id === activeId"
                    :aria-describedby="'scenario-goal-' + scenario.id"
                    @change="choose(scenario)" />
                <div class="scenario-text">
                    <label :for="'scenario-' + scenario.id">
                        {{ scenario.title }}
                        <span v-if="scenario.shared" class="scenario-shared">(shared scenario)</span>
                    </label>
                    <p class="scenario-goal" :id="'scenario-goal-' + scenario.id">{{ scenario.goal }}</p>
                </div>
                <svg class="scenario-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path :d="icon(scenario)" />
                </svg>
            </div>
        </fieldset>

        <div v-if="active" class="scenario-card">
            <h3>{{ active.title }}</h3>
            <p><strong>What you will learn:</strong> {{ active.goal }}</p>
            <p>{{ active.story }}</p>
            <!-- before the changes to try: what the simulation cannot show -->
            <div v-if="active.modelNote || insulinEffect" class="ss-inset model-note"
                :class="{ 'ss-warning': noteIsWarning, 'note-open': noteOpen }">
                <strong>About this simulation:</strong>
                <!-- always said, also for scenarios from educators -->
                <template v-if="insulinEffect">
                    In this scenario, insulin works about {{ insulinEffect }}% as well as usual.
                </template>
                {{ noteParts.first }}
                <!-- on phones, the rest is shown on request, so that the
                     charts are reached sooner -->
                <span v-if="noteParts.rest" class="note-rest" id="noteRest">{{ noteParts.rest }}</span>
                <button v-if="noteParts.rest" type="button" class="ss-link-button note-more no-print"
                    :aria-expanded="noteOpen" aria-controls="noteRest"
                    @click="noteOpen = !noteOpen">
                    {{ noteOpen ? "Read less" : "Read more" }}
                </button>
            </div>

            <!-- on phones, a sheet at the bottom of the screen, so that the
                 changes can be tried while looking at the charts -->
            <div class="whatif-sheet" :class="{ open: sheetOpen }"
                @keydown.esc="closeSheet">
                <h4>
                    <span class="whatif-title">Try a change</span>
                    <button type="button" class="whatif-toggle" ref="sheetToggle"
                        :aria-expanded="sheetOpen" aria-controls="whatifList"
                        @click="sheetOpen = !sheetOpen">
                        Try a change
                        <span class="whatif-count">({{ active.whatIfs.length }})</span>
                    </button>
                </h4>
                <ul class="scenario-whatifs" id="whatifList">
                    <li v-for="whatIf in active.whatIfs" :key="whatIf.label">
                        <button :aria-pressed="whatIf.label === activeWhatIf"
                            :class="{ 'is-showing': whatIf.label === activeWhatIf }"
                            @click="tryWhatIf(whatIf)">{{ whatIf.label }}</button>
                        <span>
                            <strong v-if="whatIf.label === activeWhatIf" class="whatif-showing">
                                Showing on the charts.
                            </strong>
                            {{ whatIf.description }}
                        </span>
                    </li>
                </ul>
            </div>

            <ScenarioQuiz v-if="active.quiz" :quiz="active.quiz" @show="showAnswer" />

            <details>
                <summary>Things to remember</summary>
                <ul>
                    <li v-for="point in active.keyPoints" :key="point">{{ point }}</li>
                </ul>
            </details>

            <div class="ss-inset">
                This is practice with a made-up person. It cannot tell you what
                dose to take. Always follow the advice of your diabetes team.
            </div>
        </div>
    </div>
</template>


<style scoped>
.scenario-choice {
    border: none;
    padding: 0;
    margin: 0;
    min-width: 0;
}

.scenario-choice legend {
    font-weight: bold;
    padding: 0;
    margin-bottom: 0.25rem;
}

.scenario-card {
    margin-top: 1rem;
}

/* a scenario as a card: the whole card can be clicked */
.scenario-option {
    align-items: center;
    gap: 0.6rem;
    border: 2px solid var(--ss-border);
    border-radius: var(--ss-radius);
    padding: 0.5rem 0.6rem;
    margin-bottom: 0.4rem;
    cursor: pointer;
    background-color: var(--ss-card);
}

.scenario-option:hover {
    border-color: var(--ss-border-strong);
}

.scenario-option.selected {
    border-color: var(--ss-primary);
    background-color: var(--ss-primary-light);
}

.scenario-text {
    flex: 1 1 auto;
    min-width: 0;
}

.lt1-container .scenario-option label {
    display: block;
    font-weight: bold;
    padding: 0;
}

.lt1-container .scenario-goal {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.35;
    color: var(--ss-text-secondary);
}

.scenario-option.selected .scenario-goal {
    color: var(--ss-text);
}

.scenario-icon {
    flex: none;
    width: 1.75rem;
    height: 1.75rem;
    fill: none;
    stroke: var(--ss-primary);
    stroke-width: 1.75;
    stroke-linecap: round;
    stroke-linejoin: round;
}

/* the change that is on the charts: filled, with a tick (a picture, so
   that the name of the button stays the name of the change) */
.lt1-container .scenario-whatifs button.is-showing {
    background-color: var(--ss-primary);
    color: #ffffff;
    padding-left: 2.25rem;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M5 12.5l4.5 4.5L19 7.5' fill='none' stroke='white' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: 0.6rem center;
    background-size: 1.25rem;
}

.lt1-container .scenario-whatifs button.is-showing:hover {
    background-color: var(--ss-primary-dark);
}

.lt1-container .scenario-whatifs button.is-showing:focus-visible {
    background-color: var(--ss-focus);
    background-image: none;
    color: var(--ss-text);
}

@media print {
    .lt1-container .scenario-whatifs button.is-showing {
        background: none;
        color: var(--ss-text);
        padding-left: 0;
    }
}

.whatif-showing {
    color: var(--ss-text);
}

/* the note on the simulation: whole on larger screens and in print */
.lt1-container .note-more {
    display: none;
    min-height: 1.5rem;
    margin: 0;
}

@media screen and (max-width: 879px) {
    .model-note:not(.note-open) .note-rest {
        display: none;
    }

    .lt1-container .note-more {
        display: inline;
    }
}

.scenario-shared {
    color: var(--ss-text-secondary);
}

.scenario-whatifs {
    list-style: none;
    padding: 0;
    margin: 0 0 1rem 0;
}

.scenario-whatifs li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 0.75rem;
    margin-bottom: 0.5rem;
}

.scenario-whatifs span {
    flex: 1 1 12rem;
    color: var(--ss-text-secondary);
}

/* the toggle is only needed for the sheet on phones */
.whatif-toggle {
    display: none;
}

@media screen and (max-width: 879px) {
    .whatif-sheet {
        position: fixed;
        z-index: 10;
        left: 0;
        right: 0;
        bottom: 0;
        background-color: var(--ss-card);
        border-top: 4px solid var(--ss-primary);
        box-shadow: 0 -2px 8px rgba(33, 43, 50, 0.25);
        padding: 0 1rem;
    }

    .whatif-sheet h4 {
        margin: 0;
    }

    .whatif-title {
        display: none;
    }

    /* the whole bar is the button */
    .lt1-container .whatif-toggle {
        display: flex;
        width: 100%;
        margin: 0.5rem 0;
        align-items: center;
        gap: 0.4rem;
        background-color: var(--ss-primary);
        color: #ffffff;
    }

    .whatif-toggle::after {
        content: "";
        margin-left: auto;
        border: 0.4rem solid transparent;
        border-bottom-color: currentColor;
        border-top-width: 0;
    }

    .open .whatif-toggle::after {
        border-bottom-width: 0;
        border-top: 0.4rem solid currentColor;
    }

    .whatif-count {
        font-weight: normal;
    }

    .whatif-sheet .scenario-whatifs {
        display: none;
        max-height: 50vh;
        overflow-y: auto;
        margin-bottom: 0.5rem;
    }

    .whatif-sheet.open .scenario-whatifs {
        display: block;
    }
}

.scenario-card details {
    margin-bottom: 0.75rem;
}

.scenario-card summary {
    cursor: pointer;
    color: var(--ss-primary-dark);
    font-weight: bold;
    text-decoration: underline;
    padding: 0.25rem 0;
}

.scenario-card details ul {
    padding-left: 1.25rem;
    margin: 0.5rem 0;
}

.scenario-card details li {
    margin-bottom: 0.5rem;
}
</style>
