/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { Chart, Plugin, Scale } from 'chart.js'
import { IconKind, MARK_SIZE } from './EventIcons.js'

/**
 * Marks of the insulin and food chart (see EventIcons).
 *
 * A mark is always drawn at the time of its entry. So that a meal and a dose
 * at the same time do not cover each other, meals and injections of
 * background insulin are not placed by their amount, but in rows of their
 * own above the curves; their amounts are written next to them. Doses of
 * quick-acting insulin stay at their amount on the insulin scale, where the
 * curve of insulin on board starts.
 */

/** height of a row: a mark with its amount above it */
export const ROW_HEIGHT = MARK_SIZE + 14

/** the rows, from the top, by the axis of their datasets */
const ROWS: Record<string, number> = { yG: 0, yLong: 1 }

/** the kinds of marks, by the axis of their datasets */
const KINDS: Record<string, IconKind> = { y: "bolus", yG: "carbs", yLong: "longacting" }

/** space at the top of the chart that is kept free of curves and doses:
 *  the rows, and room for the mark and amount of the largest dose */
export const ROWS_HEIGHT = Object.keys(ROWS).length * ROW_HEIGHT
const RESERVED = ROWS_HEIGHT + ROW_HEIGHT

/** vertical centre of the marks of a row, below the top of the chart */
export function rowCentre(row: number): number {
    return 14 + MARK_SIZE / 2 + row * ROW_HEIGHT
}

/**
 * Returns the end of the insulin scale that keeps the top of the chart
 * free: the largest value is then shown below the rows.
 * @param largest - largest value shown
 * @param plotHeight - height of the chart inside its axes, in pixels
 */
export function scaleEndBelowRows(largest: number, plotHeight: number): number {
    const free = Math.max(plotHeight - RESERVED, plotHeight / 4)
    return largest * plotHeight / free
}

/** the datasets that are shown as marks */
function markDatasets(chart: Chart) {
    return chart.data.datasets.map((dataset, index) => {
        const style = (<{ pointStyle?: unknown }>dataset).pointStyle
        const meta = chart.getDatasetMeta(index)
        const isMarks = typeof style === "object" && !!style && chart.isDatasetVisible(index)
        return { dataset, meta, image: <HTMLImageElement>style, isMarks }
    }).filter((entry) => entry.isMarks)
}

/**
 * For the insulin scale: keeps the top of the chart free for the rows.
 * Use as afterDataLimits of the scale, with hiddenAboveData for its ticks
 * and grid lines.
 */
export function reserveRows(scale: Scale) {
    const largest = Math.max(scale.max, 1);
    (<{ $largest?: number }><unknown>scale).$largest = largest
    // the height inside the axes is not known yet; the time axis takes
    // about 30 pixels
    scale.max = scaleEndBelowRows(largest, scale.chart.height - 30)
}

/** whether a value of the insulin scale is in the part kept free */
export function isAboveData(scale: Scale, value: number): boolean {
    const largest = (<{ $largest?: number }><unknown>scale).$largest
    return largest !== undefined && value > Math.ceil(largest)
}

/** places the marks of meals and background insulin in their rows */
export const markRowsPlugin: Plugin = {
    id: "markRows",
    beforeDatasetsDraw(chart) {
        for (const { meta } of markDatasets(chart)) {
            const row = ROWS[meta.yAxisID ?? ""]
            if (row !== undefined) {
                const y = chart.chartArea.top + rowCentre(row)
                meta.data.forEach((element) => { (<{ y: number }><unknown>element).y = y })
            }
        }
    },
}

/** a mark as it is drawn */
export declare type DrawnMark = {
    kind: IconKind
    /** whether the mark is filled (a change) or white (the original day) */
    filled: boolean
    /** time of the entry, in ms */
    time: number
    amount: number
    /** centre, in pixels of the canvas (CSS pixels) */
    x: number
    y: number
    /** whether its picture is loaded, so that it can be drawn */
    ready: boolean
}

/**
 * Notes the marks that were drawn in the attribute data-marks of the
 * canvas, and the area of the chart in data-area. Marks are drawn on the
 * canvas only, so this is what tests (and people who inspect the page) can
 * read.
 */
export const reportMarksPlugin: Plugin = {
    id: "reportMarks",
    afterDatasetsDraw(chart) {
        const marks: DrawnMark[] = []
        for (const { dataset, meta, image } of markDatasets(chart)) {
            const points = <{ x: number, y: number }[]>dataset.data
            points.forEach((point, i) => {
                const element = meta.data[i]
                if (!element || !isFinite(point?.y) || !(point.y > 0)) {
                    return
                }
                marks.push({
                    kind: KINDS[meta.yAxisID ?? ""],
                    filled: !decodeURIComponent(image.src ?? "").includes('fill="#ffffff"'),
                    time: point.x,
                    amount: point.y,
                    x: Math.round(element.x),
                    y: Math.round(element.y),
                    ready: !!image.complete && image.naturalWidth > 0,
                })
            })
        }
        const text = JSON.stringify(marks)
        if (chart.canvas.dataset.marks !== text) {
            chart.canvas.dataset.marks = text
            const { left, right, top, bottom } = chart.chartArea
            chart.canvas.dataset.area = JSON.stringify({ left, right, top, bottom })
        }
    },
}
