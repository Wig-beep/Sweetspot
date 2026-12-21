/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

/**
 * Small pictures for the entries of a day: a syringe for insulin, a knife
 * and fork for food, and so on. They are used as marks on the insulin and
 * food chart, in its legend, in the timeline and in the help texts, so that
 * the same picture always means the same thing. They are decoration: names
 * and numbers always say the same in words.
 */

export declare type IconKind = "bolus" | "longacting" | "carbs" | "glucose" | "exercise" | "basal"

/** line drawings in a 24 by 24 box */
export const ICON_PATHS: Record<IconKind, string> = {
    // syringe: plunger, barrel with a mark, needle
    bolus: "M17 3l4 4M19 5l-3 3M14 6l4 4-8 8-4-4zM12 10l2 2M8 16l-5 5",
    longacting: "M17 3l4 4M19 5l-3 3M14 6l4 4-8 8-4-4zM12 10l2 2M8 16l-5 5",
    // fork and knife
    carbs: "M6 3v6a2 2 0 0 0 4 0V3M8 3v18M17 3v18M17 3c-2.5 2-3.5 5-3.5 9H17",
    // drop
    glucose: "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z",
    // pulse
    exercise: "M3 12h4l3-7 4 14 3-7h4",
    // pump
    basal: "M4 8h13v9H4zM7 12h5M17 12h3",
}

/** colours of the marks (dark enough for white pictures on them) */
export const ICON_COLORS: Record<IconKind, string> = {
    bolus: "#CA0928",
    longacting: "#1E7846",
    carbs: "#003160",
    glucose: "#4D7C33",
    exercise: "#586067",
    basal: "#CA0928",
}

/**
 * how a picture is drawn: "plain" is the drawing alone; "solid" and
 * "hollow" are marks for charts, white on a filled badge or coloured on a
 * white badge with a coloured edge (for the original day in a comparison)
 */
export declare type IconStyle = "plain" | "solid" | "hollow"

/** size of the marks on charts, in CSS pixels */
export const MARK_SIZE = 24

/**
 * Returns a picture as SVG. Marks of background insulin are square, the
 * others round, so that they can be told apart without colour.
 */
export function iconSvg(kind: IconKind, style: IconStyle = "plain",
    color = ICON_COLORS[kind]): string {
    const path = (stroke: string, width: number) =>
        `<path d="${ICON_PATHS[kind]}" fill="none" stroke="${stroke}" stroke-width="${width}" `
        + `stroke-linecap="round" stroke-linejoin="round"/>`
    let body: string
    if (style === "plain") {
        body = path(color, 2)
    }
    else {
        const solid = style === "solid"
        const fill = solid ? color : "#ffffff"
        const badge = kind === "longacting"
            ? `<rect x="1.5" y="1.5" width="21" height="21" rx="4" fill="${fill}" stroke="${color}" stroke-width="2"/>`
            : `<circle cx="12" cy="12" r="10.5" fill="${fill}" stroke="${color}" stroke-width="2"/>`
        body = badge + `<g transform="translate(4.8 4.8) scale(0.6)">${path(solid ? "#ffffff" : color, 2.6)}</g>`
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" `
        + `width="${MARK_SIZE}" height="${MARK_SIZE}">${body}</svg>`
}

/** Returns a picture as an address that can be used for images and backgrounds. */
export function iconUrl(kind: IconKind, style: IconStyle = "plain", color?: string): string {
    return "data:image/svg+xml," + encodeURIComponent(iconSvg(kind, style, color))
}

const marks = new Map<string, HTMLImageElement>()
const loading: Promise<unknown>[] = []

/**
 * Returns a mark for a chart: an image, which charts draw sharply at any
 * screen resolution. Images load a moment after they are made; see
 * marksReady.
 */
export function markImage(kind: IconKind, filled: boolean): HTMLImageElement {
    const key = kind + "/" + filled
    let image = marks.get(key)
    if (!image) {
        image = new Image(MARK_SIZE, MARK_SIZE)
        const created = image
        loading.push(new Promise((resolve) => {
            created.onload = resolve
            created.onerror = resolve
        }))
        image.src = iconUrl(kind, filled ? "solid" : "hollow")
        marks.set(key, image)
    }
    return image
}

/**
 * Resolves when all marks can be drawn: charts that were drawn before must
 * then be drawn again.
 */
export function marksReady(): Promise<unknown> {
    // all of them, also those that are only used later (in a comparison)
    for (const kind of <IconKind[]>["bolus", "carbs", "longacting"]) {
        markImage(kind, true)
        markImage(kind, false)
    }
    return Promise.all(loading)
}
