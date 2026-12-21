<script lang="ts">
/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { defineComponent, PropType } from 'vue'
import { DescribedDay } from '../../common/ChartDescriptions.js'
import { GlucoseMetrics } from '../../common/GlucoseMetrics.js'

type Part = { key: "high" | "inRange" | "low", label: string, percent: number }

/**
 * Stacked time-in-range bars (high, in range, low) of one or more days,
 * one above the other, as horizontal bars. The percentages are written next to each
 * bar, so the bars themselves are hidden from screen readers.
 */
export default defineComponent({
    props: {
        days: {
            type: Array as PropType<DescribedDay[]>,
            required: true,
        },
    },

    methods: {
        /** parts of a bar, from left (low glucose) to right (high) */
        parts(metrics: GlucoseMetrics): Part[] {
            const value = (percent: number) => isFinite(percent) ? percent : 0
            return [
                { key: "low", label: "Low (below 3.9)", percent: value(metrics.timeBelowRange) },
                { key: "inRange", label: "In range (3.9 to 10)", percent: value(metrics.timeInRange) },
                { key: "high", label: "High (above 10)", percent: value(metrics.timeAboveRange) },
            ]
        },
    },
})
</script>


<template>
    <div class="tir-days">
        <figure v-for="day in days" :key="day.name" class="tir-day">
            <figcaption>{{ day.name }}</figcaption>
            <div class="tir-bar" aria-hidden="true">
                <span v-for="part in parts(day.metrics)" :key="part.key"
                    :class="'tir-' + part.key"
                    :style="{ flexGrow: part.percent }"></span>
            </div>
            <ul class="tir-values">
                <li v-for="part in parts(day.metrics)" :key="part.key">
                    <span class="tir-swatch" :class="'tir-' + part.key" aria-hidden="true"></span>
                    <span>{{ part.label }}</span>
                    <strong>{{ Math.round(part.percent) }}%</strong>
                </li>
            </ul>
        </figure>
    </div>
</template>


<style scoped>
/* one day above the other, with bars of the same width, so that they can
   be compared at a glance */
.tir-days {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    margin: 0.5rem 0 1rem 0;
}

.tir-day {
    margin: 0;
    min-width: 0;
}

.tir-day figcaption {
    font-weight: bold;
    margin-bottom: 0.25rem;
}

/* the colours of the glucose chart */
.tir-bar {
    height: 1.75rem;
    display: flex;
    border: 1px solid var(--ss-border-strong);
    background: var(--ss-card);
}

.tir-bar span {
    flex-basis: 0;
    min-width: 0;
}

/* a thin line between parts, so that they can be told apart without colour */
.tir-bar span + span {
    border-left: 2px solid var(--ss-card);
}

.tir-high {
    background-color: rgb(90, 150, 250);
}

.tir-inRange {
    background-color: rgb(120, 176, 89);
}

.tir-low {
    background-color: rgb(194, 1, 18);
}

.tir-values {
    list-style: none;
    padding: 0;
    margin: 0.35rem 0 0 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.15rem 1.25rem;
    font-size: 0.95rem;
}

.tir-values li {
    display: flex;
    align-items: center;
    gap: 0.4rem;
}

.tir-values strong {
    font-size: 1.05rem;
}

.tir-swatch {
    flex: none;
    display: inline-block;
    width: 0.75rem;
    height: 0.75rem;
    border: 1px solid var(--ss-border-strong);
}
</style>
