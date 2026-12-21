/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

/**
 * A shorter name for an entry of the legend of a chart: the unit in brackets
 * is left out (the axis titles give it), and long names are shortened, e.g.
 * "Original quick-acting insulin on board (units)" becomes "Original
 * insulin on board". Names of changes are kept.
 */
export function shortLegendLabel(text: string): string {
    return text
        .replace(/ \((units|grams)[^)]*\)$/, "")
        .replace(/quick-acting insulin on board/i, (m) => m[0] === "Q" ? "Insulin on board" : "insulin on board")
        .replace(/background insulin injection/i, (m) => m[0] === "B" ? "Background injection" : "background injection")
}
