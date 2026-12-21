<script lang="ts">
/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { defineComponent, PropType } from 'vue'
import { GlucoseMetrics } from '../../common/GlucoseMetrics.js'
import AccordionBox from './AccordionBox.vue'
import { DescribedDay } from '../../common/ChartDescriptions.js'
import TimeInRangeBars from './TimeInRangeBars.vue'
import ChartHelp from './ChartHelp.vue'

type Row = {
    key: keyof GlucoseMetrics
    unit: string
    decimals: number
    /** whether a higher or lower value means better glucose control */
    better?: "higher" | "lower"
}

const rows: Row[] = [
    { key: "timeInRange", unit: "%", decimals: 0, better: "higher" },
    { key: "timeBelowRange", unit: "%", decimals: 0, better: "lower" },
    { key: "timeVeryLow", unit: "%", decimals: 0, better: "lower" },
    { key: "timeAboveRange", unit: "%", decimals: 0, better: "lower" },
    { key: "meanGlucose", unit: "mmol/L", decimals: 1 },
    { key: "minGlucose", unit: "mmol/L", decimals: 1 },
    { key: "maxGlucose", unit: "mmol/L", decimals: 1 },
    { key: "bolusInsulin", unit: "units", decimals: 1 },
    { key: "basalInsulin", unit: "units", decimals: 1 },
    { key: "carbs", unit: "g", decimals: 0 },
]

/**
 * the unit after a number, as in NHS content: no space before symbols (51%,
 * 5.8mmol/L, 50g), a space before words (6 units)
 */
function unitText(row: Row): string {
    return /^[a-z]{3,}$/.test(row.unit) ? " " + row.unit : row.unit
}

export default defineComponent({
    components: { AccordionBox, TimeInRangeBars, ChartHelp },

    props: {
        /** metrics of the simulated (what-if) day */
        metrics: {
            type: Object as PropType<GlucoseMetrics | null>,
            default: null,
        },
        /** metrics of the logged day, if it differs from the what-if day */
        baseline: {
            type: Object as PropType<GlucoseMetrics | null>,
            default: null,
        },
        /**
         * whether changes are not called better or worse, because the
         * simulation cannot show the main effect of the scenario
         */
        noVerdict: {
            type: Boolean,
            default: false,
        },
        /** whether metrics without baseline belong to a logged day */
        isLoggedDay: {
            type: Boolean,
            default: false,
        },
    },

    data() {
        return { rows }
    },

    computed: {
        /** days shown as time-in-range bars, as the columns of the table */
        days(): DescribedDay[] {
            if (!this.metrics) {
                return []
            }
            if (this.baseline) {
                return [
                    { name: this.$t("logged"), metrics: this.baseline },
                    { name: this.$t("whatif"), metrics: this.metrics },
                ]
            }
            return [{
                name: this.isLoggedDay ? this.$t("logged") : this.$t("simulated"),
                metrics: this.metrics,
            }]
        },
    },

    methods: {
        format(value: number, row: Row): string {
            return isFinite(value) ? value.toFixed(row.decimals) + unitText(row) : "-"
        },
        difference(row: Row): string {
            const diff = this.metrics![row.key] - this.baseline![row.key]
            const rounded = Number(diff.toFixed(row.decimals))
            if (!isFinite(rounded)) {
                return "-"
            }
            if (rounded === 0) {
                return this.$t("noChange")
            }
            const sign = rounded > 0 ? "+" : ""
            return sign + rounded.toFixed(row.decimals) + unitText(row)
        },
        /** CSS class telling whether the change improves glucose control */
        differenceClass(row: Row): string {
            const diff = Number((this.metrics![row.key]
                - this.baseline![row.key]).toFixed(row.decimals))
            if (this.noVerdict || !row.better || !isFinite(diff) || diff === 0) {
                return ""
            }
            const improved = (row.better === "higher") === (diff > 0)
            return improved ? "improved" : "worsened"
        },
    },
})
</script>


<template>
    <AccordionBox :title="$t('title')" :initial="true" v-if="metrics">
        <ChartHelp title="How to read this summary">
            <ul>
                <li>
                    <span class="help-band"></span>
                    <span>Time in range is the part of the day when glucose was between 3.9 and 10mmol/L.
                        <template v-if="!noVerdict">More is better.</template></span>
                </li>
                <li>
                    <span class="help-line" style="border-color: rgb(194, 1, 18)"></span>
                    <span>Time low is the part of the day when glucose was below 3.9mmol/L.
                        <template v-if="!noVerdict">Less is better.</template></span>
                </li>
                <li>
                    <span class="help-line" style="border-color: rgb(90, 150, 250)"></span>
                    <span>Time high is the part of the day when glucose was above 10mmol/L.</span>
                </li>
                <li v-if="noVerdict">
                    <span class="help-tip">Take care</span>
                    <span>The simulation cannot show the main effect in this scenario. More time in range here does not mean a choice is safer.</span>
                </li>
                <li>
                    <span class="help-tip">Tip</span>
                    <span>After you try a change, each bar is one day: the original day and the day with the change. The table gives the same in numbers, and the difference.</span>
                </li>
            </ul>
        </ChartHelp>
        <h4>{{ $t("timeInRangeHeading") }}</h4>
        <TimeInRangeBars :days="days" />
        <p class="ss-hint threshold-note">{{ $t("thresholdNote") }}</p>
        <h4>{{ $t("detailsHeading") }}</h4>
        <table class="scenario-comparison">
            <thead>
                <tr>
                    <th></th>
                    <th v-if="baseline">{{ $t("logged") }}</th>
                    <th>{{ baseline ? $t("whatif")
                        : isLoggedDay ? $t("logged") : $t("simulated") }}</th>
                    <th v-if="baseline">{{ $t("change") }}</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="row in rows" :key="row.key">
                    <td>{{ $t(row.key) }}</td>
                    <td v-if="baseline">{{ format(baseline[row.key], row) }}</td>
                    <td>{{ format(metrics[row.key], row) }}</td>
                    <td v-if="baseline" :class="differenceClass(row)">
                        {{ difference(row) }}
                        <span v-if="differenceClass(row)" class="verdict">
                            {{ differenceClass(row) === "improved" ? $t("better") : $t("worse") }}
                        </span>
                    </td>
                </tr>
            </tbody>
        </table>
        <p v-if="isLoggedDay && !baseline" class="scenario-hint">{{ $t("hint") }}</p>
    </AccordionBox>
</template>


<style scoped>
.scenario-comparison {
    width: 100%;
    border-collapse: collapse;
}

.scenario-comparison th,
.scenario-comparison td {
    padding: 4px 8px;
    text-align: right;
}

.scenario-comparison td:first-child {
    text-align: left;
}

/* small phones: tighter cells so that four columns fit */
@media (max-width: 420px) {
    .scenario-comparison {
        font-size: 0.8rem;
    }

    .scenario-comparison th,
    .scenario-comparison td {
        padding: 3px 3px;
    }
}

.scenario-comparison tbody tr:nth-child(odd) {
    background: rgba(127, 127, 127, 0.1);
}

/* colours with enough contrast; the words better/worse say the same
   for people who cannot tell the colours apart */
.scenario-comparison .improved {
    color: #007f3b;
    font-weight: bold;
}

.scenario-comparison .worsened {
    color: #d5281b;
    font-weight: bold;
}

.scenario-comparison .verdict {
    display: block;
    font-size: 0.85em;
}

.scenario-hint {
    color: var(--ss-text-secondary);
    margin-top: 0.5rem;
}
</style>


<i18n locale="en">
{
    "title": "Day summary",
    "timeInRangeHeading": "Time in range (glucose in mmol/L)",
    "thresholdNote": "Low means below 3.9mmol/L, as in glucose sensor reports. Many courses, including DAFNE, call a glucose below 3.5mmol/L a hypo.",
    "detailsHeading": "Details",
    "logged": "Original day",
    "whatif": "With change",
    "simulated": "Simulated day",
    "change": "Difference",
    "noChange": "no change",
    "hint": "Try a change in a scenario, or change the timeline, to compare it with the original day.",
    "timeInRange": "Time in range (3.9 to 10mmol/L)",
    "timeBelowRange": "Time low (below 3.9mmol/L)",
    "timeVeryLow": "Time very low (below 3mmol/L)",
    "timeAboveRange": "Time high (above 10mmol/L)",
    "meanGlucose": "Average glucose",
    "minGlucose": "Lowest glucose",
    "maxGlucose": "Highest glucose",
    "bolusInsulin": "Quick-acting insulin",
    "basalInsulin": "Background insulin",
    "carbs": "Carbs",
    "better": "better",
    "worse": "worse",
}
</i18n>
