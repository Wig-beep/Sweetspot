<script lang="ts">
/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { defineComponent, PropType } from 'vue'
import { shortLegendLabel } from '../util/LegendLabels.js'
import { ColourKey, LegendLine, SYMBOL_SIZE } from '../util/LegendToggles.js'

/**
 * The legend of a chart, above it: what the colours mean, and the lines of
 * the chart. The lines are buttons that hide and show them, with a mouse,
 * by touch or with a keyboard.
 */
export default defineComponent({
    props: {
        lines: {
            type: Array as PropType<LegendLine[]>,
            required: true,
        },
        /** colours of the curves, listed before the lines */
        keys: {
            type: Array as PropType<ColourKey[]>,
            default: () => [],
        },
        /** name of the list, for screen readers */
        name: { type: String, default: "Legend" },
    },

    emits: ["toggle", "hover"],

    data() {
        return { size: SYMBOL_SIZE }
    },

    methods: {
        /** names without units, which the axes of the chart give */
        short: shortLegendLabel,
        /** emphasis with a mouse only: after a tap, it would stay */
        pointerOver(event: PointerEvent, index: number) {
            if (event.pointerType === "mouse") {
                this.$emit("hover", index)
            }
        },
    },

    computed: {
        canToggle(): boolean {
            return this.lines.some((line) => line.toggles)
        },
    },
})
</script>


<template>
    <div v-if="lines.length || keys.length" class="chart-legend">
        <ul :aria-label="name">
            <li v-for="key in keys" :key="key.text" class="legend-entry">
                <span class="legend-colour" :style="{ borderColor: key.color }" aria-hidden="true"></span>
                {{ key.text }}
            </li>
            <li v-for="line in lines" :key="line.index">
                <button v-if="line.toggles" type="button" class="legend-entry legend-toggle"
                    :class="{ 'is-hidden': !line.shown }" :aria-pressed="line.shown"
                    @click="$emit('toggle', line.index)"
                    @pointerenter="pointerOver($event, line.index)" @pointerleave="$emit('hover', null)"
                    @focus="$emit('hover', line.index)" @blur="$emit('hover', null)">
                    <img v-if="line.symbol" :src="line.symbol" alt="" :height="size.height" />
                    <!-- changes have buttons of the same name in the scenario -->
                    <span class="visually-hidden">{{ line.isMark ? "Marks:" : "Line:" }}</span>
                    <span class="legend-name">{{ short(line.text) }}</span>
                    <span v-if="!line.shown" class="visually-hidden">(hidden)</span>
                </button>
                <span v-else class="legend-entry">
                    <img v-if="line.symbol" :src="line.symbol" alt="" :height="size.height" />
                    {{ short(line.text) }}
                </span>
            </li>
        </ul>
        <p v-if="canToggle" class="legend-hint no-print">Select a name in the legend to hide or show it.</p>
    </div>
</template>


<style scoped>
.chart-legend {
    margin: 0.25rem 0 0 0;
    font-size: 0.9rem;
}

.chart-legend ul {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.5rem;
}

.legend-entry {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 1.75rem;
    padding: 0 0.4rem;
    color: var(--ss-text);
}

.legend-colour {
    display: inline-block;
    width: 1.5rem;
    height: 0;
    border-top: 4px solid;
}

/* smaller than the other buttons, but at least 24px high (WCAG 2.5.8) */
.lt1-container .chart-legend button.legend-toggle {
    font-size: inherit;
    font-weight: normal;
    min-height: 1.75rem;
    margin: 0;
    padding: 0 0.5rem;
    border: 1px solid var(--ss-border-strong);
    border-radius: 1rem;
    background-color: var(--ss-card);
    color: var(--ss-text);
}

.lt1-container .chart-legend button.legend-toggle:hover {
    background-color: var(--ss-primary-light);
}

.lt1-container .chart-legend button.legend-toggle:focus-visible {
    background-color: var(--ss-focus);
    border-color: var(--ss-text);
    box-shadow: 0 4px 0 var(--ss-text);
}

/* a hidden line: struck through, and said in words to screen readers */
.lt1-container .chart-legend button.is-hidden {
    border-style: dashed;
    color: var(--ss-text-secondary);
}

.is-hidden .legend-name {
    text-decoration: line-through;
}

.is-hidden img {
    opacity: 0.35;
}

.legend-hint {
    margin: 0.15rem 0 0 0;
    font-size: 0.85rem;
    color: var(--ss-text-secondary);
}

@media print {
    .lt1-container .chart-legend button.legend-toggle {
        border: none;
        padding: 0 0.4rem;
    }
}
</style>
