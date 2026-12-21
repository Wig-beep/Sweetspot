/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

/** a step of the tour (see GuidedTour.vue) */
export declare type TourStep = {
    title: string
    text: string
    /** CSS selector of the part of the page; none for general steps */
    target?: string
    /** the part is the closest ancestor of the target matching this selector */
    within?: string
}

/**
 * The tour of the page. It is always shown on the practice scenario
 * TOUR_SCENARIO, which the page opens when the tour starts (and it gives
 * the learner's day back at the end), so that every step is true and has
 * its part of the page. At TOUR_CHANGE_STEP the page tries the first change
 * of the scenario, so that the steps after it have two days to compare.
 */
export const TOUR_STEPS: TourStep[] = [
    {
        title: "Welcome to SweetSpot",
        text: "SweetSpot lets you practise insulin and food choices on a made-up person. This tour shows each part of the page on a practice scenario. If you had a day open, you get it back when the tour ends.",
    },
    {
        title: "Choose a practice scenario",
        text: "Each scenario is a day in the life of a made-up person. It says what you will learn. The tour has opened this one.",
        target: ".scenario-option input:checked",
        within: ".scenario-option",
    },
    {
        title: "Read the story",
        text: "The story says what happened on the day: what the person ate, and the insulin they took.",
        target: ".scenario-card",
    },
    {
        title: "The main result",
        text: "Time in range is how much of the day glucose was between 3.9 and 10mmol/L. Time low is how much of the day it was below 3.9. On this day, more time in range and less time low is better.",
        target: ".results-headline",
    },
    {
        title: "The glucose chart",
        text: "The line is glucose through the day. It is green in the target range, blue when high and red when low. Open \"How to read this chart\" for more.",
        target: "#canvas_glucose_concentration",
        within: ".accordionbox",
    },
    {
        title: "The insulin and food chart",
        text: "A syringe marks each dose of insulin, and a knife and fork marks each meal, at the time it was taken. The numbers are units of insulin and grams of carbs. The brown curve is insulin that is still working.",
        target: ".insulin-food-chart",
        within: ".accordionbox",
    },
    {
        title: "Try a change",
        text: "Each button is a different choice the person could have made. The tour has pressed the first one. On a phone, the changes are in the bar at the bottom of the screen.",
        target: ".whatif-sheet",
    },
    {
        title: "Compare the two days",
        text: "Now the charts show two days. Dashed lines and white marks are the original day. Solid lines and filled marks are the day with the change. The tiles show both numbers.",
        target: ".results-headline",
    },
    {
        title: "The day summary",
        text: "The bars show how much of each day was low, in range and high. The table under them gives the same in numbers.",
        target: ".tir-days",
        within: ".accordionbox",
    },
    {
        title: "Check what you learned",
        text: "Each scenario ends with a question, and \"Things to remember\" has the key points. You can also change the day yourself under \"Edit the day yourself\".",
        target: ".scenario-quiz",
    },
    {
        title: "One thing to remember",
        text: "This is practice with a made-up person. It cannot tell you what dose to take. Always follow the advice of your diabetes team. You can take this tour again at any time.",
    },
]

/** the scenario the tour is shown on: a change makes a clear difference */
export const TOUR_SCENARIO = "stacking"
/** the step at which the first change of the scenario is tried */
export const TOUR_CHANGE_STEP = 6
