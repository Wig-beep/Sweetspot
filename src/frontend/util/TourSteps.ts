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
 * The tour of the page. It is shown on a practice scenario, which the page
 * opens at TOUR_SCENARIO_STEP; at TOUR_CHANGE_STEP it tries the first change
 * of the scenario, so that the steps after it have two days to compare.
 */
export const TOUR_STEPS: TourStep[] = [
    {
        title: "Welcome to SweetSpot",
        text: "SweetSpot lets you practise insulin and food choices on a made-up person. Nothing here is about your own body, so you can try anything and see what happens. Select Next to look round.",
    },
    {
        title: "1. Choose a practice day",
        text: "Each card is a day in the life of a made-up person. The card says what you will learn. We have opened one for you.",
        target: ".scenario-choice",
    },
    {
        title: "2. Read the story",
        text: "The story says what happened on the day: what the person ate, and the insulin they took. Any note in a box says what the simulation cannot show.",
        target: ".scenario-card",
    },
    {
        title: "3. The main result",
        text: "Time in range is how much of the day glucose was between 3.9 and 10mmol/L. Time low is how much of the day it was below 3.9. More time in range and less time low is better.",
        target: ".results-headline",
    },
    {
        title: "4. The glucose chart",
        text: "The line is glucose through the day. It is green in the target range, blue when high and red when low. Open \"How to read this chart\" for more.",
        target: "#canvas_glucose_concentration",
        within: ".accordionbox",
    },
    {
        title: "5. The insulin and food chart",
        text: "A syringe marks each dose of insulin, and a knife and fork marks each meal. The numbers are units of insulin and grams of carbs. The brown curve is insulin that is still working.",
        target: ".insulin-food-chart",
        within: ".accordionbox",
    },
    {
        title: "6. Try a change",
        text: "Each button is a different choice the person could have made. We have pressed the first one for you. On a phone, the changes are in the bar at the bottom of the screen.",
        target: ".whatif-sheet",
    },
    {
        title: "7. Compare the two days",
        text: "Now the charts show two days. Dashed lines and white marks are the original day. Solid lines and filled marks are the day with the change. The tiles show both numbers.",
        target: ".results-headline",
    },
    {
        title: "8. The day summary",
        text: "The bars show how much of each day was low, in range and high. The table under them gives the same in numbers.",
        target: ".tir-days",
        within: ".accordionbox",
    },
    {
        title: "9. Check what you learned",
        text: "Answer the question, then open \"Things to remember\" for the key points. You can also change the day yourself under \"Edit the day yourself\".",
        target: ".scenario-quiz",
    },
    {
        title: "One thing to remember",
        text: "This is practice with a made-up person. It cannot tell you what dose to take. Always follow the advice of your diabetes team. You can take this tour again at any time.",
    },
]

/** the scenario the tour is shown on, if nothing is open yet */
export const TOUR_SCENARIO = "stacking"
/** the step from which a scenario is open */
export const TOUR_SCENARIO_STEP = 1
/** the step at which the first change of the scenario is tried */
export const TOUR_CHANGE_STEP = 6
