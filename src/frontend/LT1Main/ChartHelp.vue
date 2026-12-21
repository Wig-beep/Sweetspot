<script lang="ts">
/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { defineComponent } from 'vue'

/** A short explanation of a chart, folded away under its heading. */
export default defineComponent({
    props: {
        title: { type: String, default: "How to read this chart" },
    },
})
</script>


<template>
    <details class="chart-help no-print">
        <summary>{{ title }}</summary>
        <div class="chart-help-text">
            <slot></slot>
        </div>
    </details>
</template>


<style>
.chart-help {
    margin: 0.25rem 0 0.5rem 0;
}

.chart-help summary {
    cursor: pointer;
    color: var(--ss-primary-dark);
    text-decoration: underline;
    padding: 0.25rem 0;
    min-height: 1.5rem;
}

.chart-help-text {
    border-left: 8px solid var(--ss-primary);
    background-color: var(--ss-primary-light);
    padding: 0.5rem 1rem;
    margin: 0.25rem 0 0.5rem 0;
}

.lt1-container .chart-help-text ul {
    list-style: none;
    padding: 0;
    margin: 0;
}

.chart-help-text li {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    margin-bottom: 0.4rem;
}

.chart-help-text li > :first-child {
    flex: none;
    width: 1.75rem;
    margin-top: 0.1rem;
    text-align: center;
}

.chart-help-text .help-line {
    display: inline-block;
    height: 0;
    border-top: 4px solid;
    margin-top: 0.65rem;
}

.chart-help-text .help-dot {
    display: inline-block;
    width: 0.75rem !important;
    height: 0.75rem;
    margin: 0.4rem 0.5rem 0 0.5rem;
    border-radius: 50%;
    background-color: rgb(120, 176, 89);
}

.chart-help-text .help-tip {
    font-weight: bold;
    font-size: 0.85rem;
    width: auto !important;
    min-width: 1.75rem;
}

.chart-help-text .help-band {
    display: inline-block;
    height: 1rem;
    background-color: rgba(120, 176, 89, 0.35);
    border: 1px solid rgba(120, 176, 89, 0.8);
    box-sizing: border-box;
}
</style>
