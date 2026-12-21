/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import { Chart, ChartEvent, LegendItem, Plugin } from 'chart.js'
import { drawPoint } from 'chart.js/helpers'

/**
 * A legend drawn on the canvas of a chart can only be used with a mouse or
 * by touch, and takes room from the plot. These helpers give the entries of
 * the legend to the page instead (see ChartLegend.vue), where they are
 * buttons that work with a keyboard and screen readers too. The legend of
 * the chart itself is not displayed, but its options (which entries, their
 * order and symbols, what a click does) are still used.
 */

/** an entry of the legend of a chart */
export declare type LegendLine = {
    /** index of the dataset; negative for entries that are not lines */
    index: number
    /** its name */
    text: string
    /** whether it is shown */
    shown: boolean
    /** whether it can be shown and hidden (lines can, the target range cannot) */
    toggles: boolean
    /** its symbol, as the address of a picture; empty if there is none */
    symbol: string
    /** whether it stands for marks (of doses or meals) rather than a line */
    isMark: boolean
}

/** what a colour of the curves means */
export declare type ColourKey = { text: string, color: string }

/** size of the symbols, in CSS pixels */
export const SYMBOL_SIZE = { width: 36, height: 18 }

/** the entries of the legend, as the options of the chart define them */
export function legendItems(chart: Chart): LegendItem[] {
    const labels = chart.options.plugins?.legend?.labels
    if (!labels?.generateLabels) {
        return []
    }
    let items = labels.generateLabels(chart)
    if (labels.filter) {
        items = items.filter((item) => labels.filter!(item, chart.data))
    }
    if (labels.sort) {
        items.sort((a, b) => labels.sort!(a, b, chart.data))
    }
    return items
}

/** whether the symbol of a legend entry is the picture of a mark */
function isImage(style: unknown): style is HTMLImageElement {
    return !!style && typeof style === "object" && "src" in style && !!style.src
}

/** draws the symbol of a legend entry and returns it as a picture */
function symbolOf(item: LegendItem): string {
    const style = item.pointStyle
    if (isImage(style)) {
        // the picture of a mark (e.g. the syringe of a dose): used as it is
        return style.src
    }
    const { width, height } = SYMBOL_SIZE
    const canvas = document.createElement("canvas")
    const scale = 2
    canvas.width = width * scale
    canvas.height = height * scale
    const ctx = canvas.getContext("2d")
    if (!ctx) {
        return ""
    }
    ctx.scale(scale, scale)
    if (style && typeof style === "object") {
        // a picture, e.g. a line pattern: as large as fits
        const picture = <HTMLCanvasElement>style
        const fit = Math.min(width / picture.width, height / picture.height, 1)
        const w = picture.width * fit
        const h = picture.height * fit
        ctx.drawImage(picture, (width - w) / 2, (height - h) / 2, w, h)
    }
    else {
        ctx.fillStyle = item.fillStyle ?? "transparent"
        ctx.strokeStyle = item.strokeStyle ?? "transparent"
        ctx.lineWidth = Math.min(item.lineWidth ?? 1, 2)
        if (!style || style === "rect") {
            ctx.fillRect(width / 2 - 7, 1, 14, height - 2)
            ctx.strokeRect(width / 2 - 7, 1, 14, height - 2)
        }
        else {
            drawPoint(ctx, {
                pointStyle: style, rotation: item.rotation ?? 0,
                radius: 5, borderWidth: ctx.lineWidth,
            }, width / 2, height / 2)
        }
    }
    return canvas.toDataURL()
}

/**
 * Reports the entries of the legend whenever they change (added, removed,
 * renamed, shown or hidden).
 */
export function legendLinesPlugin(onChange: (lines: LegendLine[]) => void): Plugin {
    let last = ""
    return {
        id: "legendLines",
        afterUpdate(chart) {
            const items = legendItems(chart)
            const lines = items.map((item) => {
                const index = item.datasetIndex ?? -1
                return {
                    index,
                    text: index >= 0 ? chart.data.datasets[index].label ?? item.text : item.text,
                    shown: index < 0 || chart.isDatasetVisible(index),
                    toggles: index >= 0,
                    isMark: isImage(item.pointStyle),
                }
            })
            // the symbols are only drawn again when something changed
            const json = JSON.stringify(lines.map((line, i) => {
                const item = items[i]
                const dataset = <any>chart.data.datasets[line.index] ?? {}
                const style = <any>item.pointStyle
                return [line, typeof style === "string" ? style : style?.src ?? "picture",
                    item.fillStyle, item.strokeStyle, dataset.borderDash]
            }))
            if (json !== last) {
                last = json
                onChange(lines.map((line, i) => ({ ...line, symbol: symbolOf(items[i]) })))
            }
        },
    }
}

/** shows or hides a line, as a click on its legend entry does */
export function toggleLegendLine(chart: Chart, index: number) {
    const legend = chart.legend
    const item = legendItems(chart).find((entry) => entry.datasetIndex === index)
    const onClick = chart.options.plugins?.legend?.onClick
    if (!legend || !item || !onClick) return
    // the handlers of the charts do not use the event
    onClick.call(legend, <ChartEvent><unknown>null, item, legend)
}
