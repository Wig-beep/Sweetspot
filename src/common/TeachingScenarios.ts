/**
 * This file is part of LoopInsighT1, an open source tool to
 * simulate closed-loop glycemic control in type 1 diabetes.
 * Distributed under the MIT software license.
 * See https://lt1.org for further information.
 */

import PatientEvent from '../types/PatientEvent.js'
import { sortByTime } from './PatientEvents.js'

/**
 * Teaching scenarios for people learning to adjust insulin (e.g., on a DAFNE
 * course). Each scenario is a simulated day of a virtual person on multiple
 * daily injections, plus what-ifs that show the effect of a different choice.
 *
 * Doses are calibrated to the default virtual patient (about 1 U per 10 g of
 * carbs) and to the exercise model where exercise is involved. They are
 * illustrations for discussion, not recommendations for anyone's own doses,
 * and should be reviewed by diabetes educators before use with learners.
 */

/**
 * Sources: the teaching points follow the DAFNEplus RCT workbooks (version
 * 1.0, July 2018), referred to below as "W<week> p<page>". The workbooks are
 * not part of this repository. They are the 2018 trial edition, so current
 * DAFNE courses may differ: educators confirm the texts (issue #24).
 */

/** an alternative to the logged day */
export declare type WhatIf = {
    /** short name, also shown in the chart legend */
    label: string
    /** what is changed and why */
    description: string
    /** events of the what-if day */
    events: PatientEvent[]
}

/** an answer to a quiz question */
export declare type QuizAnswer = {
    text: string
    /** whether this is the right answer (one per question) */
    correct: boolean
    /** why the answer is right or not, as the simulation shows */
    feedback: string
    /** label of the what-if showing this answer, or none for the original day */
    whatIf?: string
}

/** a question to check what was learned in a scenario */
export declare type Quiz = {
    question: string
    answers: QuizAnswer[]
}

export declare type TeachingScenario = {
    id: string
    title: string
    /** what the learner should understand */
    goal: string
    /** what happens on the logged day */
    story: string
    /** events of the logged day */
    events: PatientEvent[]
    /** alternatives to try */
    whatIfs: WhatIf[]
    /** messages to take away */
    keyPoints: string[]
    /** limitations of the simulation for this scenario */
    modelNote?: string
    /** question to check what was learned */
    quiz?: Quiz
    /** whether the scenario was written by an educator (opened from a file or link) */
    shared?: boolean
}

/** creates the events of a scenario on the given day */
type ScenarioBuilder = (at: (h: number, m?: number) => Date) => TeachingScenario

const glargine = (time: Date, value: number): PatientEvent =>
    ({ time, type: "longacting", value, insulin: "glargine" })
const bolus = (time: Date, value: number): PatientEvent =>
    ({ time, type: "bolus", value })
const carbs = (time: Date, value: number, duration = 15): PatientEvent =>
    ({ time, type: "carbs", value, duration })
const glucose = (time: Date, value: number): PatientEvent =>
    ({ time, type: "glucose", value })
const exercise = (time: Date, value: number, duration: number): PatientEvent =>
    ({ time, type: "exercise", value, duration })

/** replaces the event at index with the given events (or removes it) */
function replace(events: PatientEvent[], match: (e: PatientEvent) => boolean,
    ...replacement: PatientEvent[]): PatientEvent[] {
    const index = events.findIndex(match)
    if (index < 0) {
        throw new Error("scenario event to replace not found")
    }
    const result = [...events]
    result.splice(index, 1, ...replacement)
    return sortByTime(result)
}

const isBolusAt = (time: Date) => (e: PatientEvent) =>
    e.type === "bolus" && e.time.valueOf() === time.valueOf()

const builders: ScenarioBuilder[] = [

    (at) => {
        // sources: W2 p22 (inject about 15 minutes before eating), W2 p61
        // (mealtime routine up to 15 minutes before), W2 p33 (treat a hypo
        // before the meal, not by taking less insulin)
        const logged = [
            glucose(at(7, 30), 5.6),
            carbs(at(8), 60), bolus(at(8), 6),
            glargine(at(22), 16),
        ]
        return {
            id: "bolus-timing",
            title: "When to take your mealtime insulin",
            goal: "How the timing of your quick-acting insulin changes your glucose after a meal.",
            story: "You have breakfast with 60g of carbs (6 carb portions, or CP). You take 6 units of quick-acting insulin as you start eating.",
            events: logged,
            whatIfs: [
                {
                    label: "15 minutes before eating",
                    description: "You take the same dose 15 minutes before you start eating.",
                    events: replace(logged, isBolusAt(at(8)), bolus(at(7, 45), 6)),
                },
                {
                    label: "30 minutes after eating",
                    description: "You take the same dose 30 minutes after you start eating.",
                    events: replace(logged, isBolusAt(at(8)), bolus(at(8, 30), 6)),
                },
                {
                    label: "1 hour after eating",
                    description: "You remember your insulin an hour after the meal.",
                    events: replace(logged, isBolusAt(at(8)), bolus(at(9), 6)),
                },
            ],
            quiz: {
                question: "Which timing keeps your glucose lowest after breakfast?",
                answers: [
                    { text: "Taking your insulin 15 minutes before eating", correct: true, whatIf: "15 minutes before eating",
                        feedback: "Right. The insulin has started to work when the carbs arrive, so your glucose peaks lower, at about 9mmol/L, and stays in range all morning." },
                    { text: "Taking your insulin as you start eating", correct: false,
                        feedback: "Not quite. This keeps you in range, but your glucose peaks higher, close to 10mmol/L, because the insulin starts to work after the carbs." },
                    { text: "Taking your insulin 30 minutes after eating", correct: false, whatIf: "30 minutes after eating",
                        feedback: "Not quite. The carbs arrive well before the insulin works, so your glucose goes above 10mmol/L after breakfast." },
                ],
            },
            keyPoints: [
                "Quick-acting insulin takes time to start working, but carbs start to raise your glucose within minutes.",
                "Taking your insulin about 15 minutes before you eat keeps the rise after the meal lower. Taking it late makes the rise higher.",
                "If your glucose is below 3.5mmol/L before a meal, treat the hypo with fast-acting carbs first. Do not take less insulin instead.",
                "If your glucose is low or falling before a meal, taking insulin early can cause a hypo. Follow the advice of your diabetes team.",
            ],
        }
    },

    (at) => {
        // sources: W2 p62 (safety guidelines: corrections before meals or
        // bed only, not within 3 hours of the last dose, stacking), W2 p29 to
        // p30 (correction factor 2 to 3mmol/L per unit), W1 p37 to p38
        // (snacks over 10g need insulin), W4 p6 and p8 (4 hours quoted there)
        const logged = [
            glucose(at(7, 30), 5.5),
            carbs(at(8), 60), bolus(at(8), 6),
            carbs(at(10, 30), 40, 10),
            glucose(at(12), 11.5), bolus(at(12), 2),
            glucose(at(13), 11.4), bolus(at(13), 2),
            glucose(at(14), 10.4), bolus(at(14), 2),
            glargine(at(22), 16),
        ]
        return {
            id: "stacking",
            title: "Taking correction doses too close together",
            goal: "Why doses taken close together can add up, and cause a hypo hours later.",
            story: "You had a 40g snack at 10:30am without insulin. At lunchtime your glucose is 11.5mmol/L, so you take 2 units to correct it. An hour later it is still high, so you take another 2 units. An hour after that, you take 2 more. Each correction is less than 3 hours after the last dose.",
            events: logged,
            whatIfs: [
                {
                    label: "1 correction, then wait",
                    description: "You take 1 correction of 3 units at 12pm and give it time to work.",
                    events: sortByTime([
                        ...logged.filter((e) => e.type !== "bolus" ||
                            e.time.valueOf() < at(12).valueOf()),
                        bolus(at(12), 3),
                    ]),
                },
                {
                    label: "2 corrections",
                    description: "You correct at 12pm and 1pm, but not at 2pm.",
                    events: replace(logged, isBolusAt(at(14))),
                },
                {
                    label: "Insulin for the snack",
                    description: "You take 4 units for the snack at 10:30am, so you do not need a correction.",
                    events: sortByTime([
                        ...logged.filter((e) => e.type !== "bolus" ||
                            e.time.valueOf() < at(12).valueOf()),
                        bolus(at(10, 30), 4),
                    ]),
                },
            ],
            quiz: {
                question: "At 12pm your glucose is 11.5mmol/L. Which plan avoids a hypo later in the afternoon?",
                answers: [
                    { text: "Correct at 12pm, 1pm and 2pm until your glucose comes down", correct: false,
                        feedback: "Not quite. The three corrections add up while the earlier ones are still working, and your glucose falls below 3mmol/L in the afternoon." },
                    { text: "Correct twice, at 12pm and 1pm", correct: false, whatIf: "2 corrections",
                        feedback: "Not quite. This avoids the hypo, but only just: your glucose falls to about 4mmol/L, because the second correction stacks on the first." },
                    { text: "Correct once and give it time to work", correct: true, whatIf: "1 correction, then wait",
                        feedback: "Right. One correction brings your glucose down slowly over the afternoon and it stays above 4mmol/L, with more time in range than the other plans." },
                ],
            },
            keyPoints: [
                "A correction dose keeps working for several hours, so your glucose comes down slowly.",
                "If you correct again while earlier insulin is still working, the doses add up (this is called stacking) and can cause a hypo later.",
                "The insulin on board line in the insulin and food chart shows how much quick-acting insulin is still working. See how it builds up with each correction.",
                "Take corrections before meals or before bed, not at other times of the day.",
                "Wait at least 3 hours after your last quick-acting dose before you correct. Many courses say 4 hours. Follow the rule from your course.",
                "Insulin you take to match the carbs you are eating does not stack in this way. Corrections do.",
                "A correction of more than 4 units is large. Ask your diabetes team before you take one.",
            ],
        }
    },

    (at) => {
        // sources: W4 p7 (high-fat meals: no extra insulin, split the dose,
        // about half before eating and half at the end; very large doses can
        // be split too), W1 p19 and p22 (fat slows digestion).
        // Fat is shown as slower absorption of part of the same 80g: 30g is
        // absorbed during the meal and 50g slowly over the next 4 hours.
        const logged = [
            glucose(at(18, 45), 5.6),
            carbs(at(19), 30, 45), carbs(at(20), 50, 240), bolus(at(19), 8),
            glargine(at(22), 16),
        ]
        return {
            id: "high-fat-meal",
            title: "High-fat meals, like pizza",
            goal: "Why a fatty meal needs a different plan, and how splitting your dose can help.",
            story: "You have pizza in the evening: 80g of carbs (8 carb portions, or CP) with lots of fat. It takes you about 90 minutes to eat. You take all 8 units of quick-acting insulin at the start of the meal.",
            events: logged,
            whatIfs: [
                {
                    label: "Half at the start, half at the end",
                    description: "You take 4 units at the start of the meal and 4 units when you finish eating, 90 minutes later.",
                    events: replace(logged, isBolusAt(at(19)),
                        bolus(at(19), 4), bolus(at(20, 30), 4)),
                },
                {
                    label: "Half at the start, half after 45 minutes",
                    description: "You take 4 units at the start of the meal and 4 units after 45 minutes, while you are still eating.",
                    events: replace(logged, isBolusAt(at(19)),
                        bolus(at(19), 4), bolus(at(19, 45), 4)),
                },
                {
                    label: "11 units all at once",
                    description: "You add 3 units for the fat, and take all 11 units at the start of the meal.",
                    events: replace(logged, isBolusAt(at(19)), bolus(at(19), 11)),
                },
            ],
            quiz: {
                question: "Which way of taking your insulin for the pizza keeps your glucose in range, without a hypo?",
                answers: [
                    { text: "All 8 units at the start of the meal", correct: false,
                        feedback: "Not quite. The insulin works before the slow carbs arrive, so your glucose falls to about 3mmol/L soon after the meal." },
                    { text: "4 units at the start and 4 units at the end of the meal", correct: true, whatIf: "Half at the start, half at the end",
                        feedback: "Right. Splitting the same dose matches the insulin to the slow meal, so your glucose stays in range all evening." },
                    { text: "11 units all at the start of the meal, with extra for the fat", correct: false, whatIf: "11 units all at once",
                        feedback: "Not quite. You do not need extra insulin for fat. All of it at the start works before the carbs arrive, so you have a serious hypo, below 2mmol/L." },
                ],
            },
            keyPoints: [
                "Fat slows down digestion. Carbs from a fatty meal arrive later, so your glucose rises slowly.",
                "Taking all your insulin at the start of a large, fatty meal can cause a hypo, because the insulin works faster than the carbs arrive.",
                "Do not add extra insulin for the fat. Split the same dose instead: about half before you eat and half when you finish. Check your glucose and look for patterns.",
                "A very large dose, over 14 units, can also be split into two injections.",
            ],
            modelNote: "The simulation cannot show fat directly. To show how fat slows digestion, 30g of the 80g is absorbed during the meal and 50g is absorbed slowly over the next 4 hours. You can see these as two carbs entries in the timeline. The total is still 80g, and the insulin is still 8 units.",
        }
    },

    (at) => {
        // sources: W1 p54 (check glucose first, 7 or more), W2 p37 to p41
        // (delayed hypos, start range 7 to 15mmol/L, effort scale 1 to 10),
        // W2 p42 to p47 (plan: cut the insulin first; half and half; exercise
        // carbs about 15g every 15 minutes during exercise), W2 p40 (check
        // every 30 minutes)
        const logged = [
            glucose(at(7, 30), 5.5),
            carbs(at(8), 60), bolus(at(8), 6),
            carbs(at(12), 60), bolus(at(12), 6),
            glucose(at(14), 8.3),
            exercise(at(14), 30, 45),
            glargine(at(22), 12),
        ]
        return {
            id: "exercise",
            title: "Exercise after a meal",
            goal: "Exercise lowers your glucose while you exercise and for hours after. Learn how less insulin or extra carbs can stop a hypo.",
            story: "You go for a 45-minute jog at a moderate pace, 2 hours after lunch. You took your usual 6 units of quick-acting insulin for lunch. Before the jog, your glucose is 8.3mmol/L, which is fine to start.",
            events: logged,
            whatIfs: [
                {
                    label: "Half the lunch insulin",
                    description: "You take half your usual lunch insulin: 3 units.",
                    events: replace(logged, isBolusAt(at(12)), bolus(at(12), 3)),
                },
                {
                    label: "15g of carbs every 15 minutes",
                    description: "You take your usual lunch insulin and have 15g of carbs at the start of the jog, and every 15 minutes while you jog.",
                    events: sortByTime([...logged,
                        carbs(at(14), 15, 5), carbs(at(14, 15), 15, 5), carbs(at(14, 30), 15, 5)]),
                },
                {
                    label: "Half the insulin and 15g of carbs",
                    description: "You take 3 units for lunch and have 15g of carbs at the start of the jog.",
                    events: sortByTime([
                        ...replace(logged, isBolusAt(at(12)), bolus(at(12), 3)),
                        carbs(at(14), 15, 5),
                    ]),
                },
            ],
            quiz: {
                question: "Which change avoids a hypo during and after the jog?",
                answers: [
                    { text: "Your usual lunch insulin, and nothing extra", correct: false,
                        feedback: "Not quite. The jog makes insulin work harder, and your glucose falls below 3mmol/L after the jog." },
                    { text: "Half your usual lunch insulin", correct: false, whatIf: "Half the lunch insulin",
                        feedback: "Not quite. This helps, but your glucose still goes below 4mmol/L after the jog." },
                    { text: "Half your lunch insulin, and 15g of carbs at the start of the jog", correct: true, whatIf: "Half the insulin and 15g of carbs",
                        feedback: "Right. Less insulin, with a little carbs, keeps your glucose above 4mmol/L during and after the jog." },
                ],
            },
            keyPoints: [
"Check your glucose before you exercise. A glucose of 7 to 15mmol/L is a good place to start. If it is below 7, have fast-acting carbs and check again first.",
                "Exercise makes your body use more glucose and makes insulin work harder, during exercise and for hours afterwards. A hypo can come up to 24 hours later.",
                "If you plan to exercise soon after a meal, take less insulin for that meal. Courses often start with about half for 30 minutes of moderate exercise. Longer or harder exercise needs a bigger cut.",
                "Small amounts of carbs during exercise can top up your glucose, for example 15g every 15 minutes. Check your glucose about every 30 minutes.",
                "Ask your diabetes team how to plan your insulin and carbs for exercise.",
            ],
            modelNote: "This scenario uses a different virtual person who responds to exercise (the Deichmann 2021 model).",
        }
    },

    (at) => {
        // sources: W4 p15 (a hypo is below 3.5mmol/L), W4 p21 (flowchart: 15g
        // fast-acting carbs, 20g if below 3.0, recheck after 15 minutes,
        // repeat if still below 4.0), W2 p31 (3.5 to 3.9 is below range but
        // not a hypo: eat 10g), W2 p62 (no correction after a hypo)
        const logged = [
            glucose(at(11, 45), 5.5),
            carbs(at(12), 50), bolus(at(12), 9),
            glucose(at(17), 3.3), carbs(at(17), 15, 5),
            glargine(at(22), 16),
        ]
        const isTreatment = (e: PatientEvent) =>
            e.type === "carbs" && e.time.valueOf() === at(17).valueOf()
        const isReading = (e: PatientEvent) =>
            e.type === "glucose" && e.time.valueOf() === at(17).valueOf()
        return {
            id: "hypo-treatment",
            title: "Treating a hypo",
            goal: "How to treat a hypo with 15g of fast-acting carbs. Check again after 15 minutes, and treat again if you need to. Do not take too much.",
            story: "You took too much insulin for lunch (9 units for 50g of carbs), so you have a hypo in the afternoon. At 5pm your glucose is 3.3mmol/L, which is a hypo. You have 15g of fast-acting carbs, but you do not check your glucose again.",
            events: logged,
            whatIfs: [
                {
                    label: "15g, check again, 15g more",
                    description: "You have 15g at 5pm, check again after 15 minutes, and have another 15g because your glucose is still low.",
                    events: sortByTime([...logged, carbs(at(17, 15), 15, 5)]),
                },
                {
                    label: "Too much: 60g",
                    description: "You have 60g of carbs at 5pm instead of 15g.",
                    events: replace(logged, isTreatment, carbs(at(17), 60, 10)),
                },
                {
                    label: "Right lunch dose",
                    description: "You take 5 units for the 50g lunch, so you do not have a hypo.",
                    events: replace(
                        replace(
                            replace(logged, isBolusAt(at(12)), bolus(at(12), 5)),
                            isTreatment),
                        isReading),
                },
            ],
            quiz: {
                question: "At 5pm your glucose is 3.3mmol/L and you have had 15g of fast-acting carbs. What should you do next?",
                answers: [
                    { text: "Nothing more: 15g is enough", correct: false,
                        feedback: "Not quite. Insulin from lunch is still working, so your glucose stays below 4mmol/L for longer." },
                    { text: "Check again after 15 minutes, and have another 15g if it is still below 4mmol/L", correct: true, whatIf: "15g, check again, 15g more",
                        feedback: "Right. The second 15g brings your glucose back above 4mmol/L within about an hour, without making it high later." },
                    { text: "Have 60g of carbs straight away, to be safe", correct: false, whatIf: "Too much: 60g",
                        feedback: "Not quite. Your glucose comes up, but later goes above 10mmol/L. Having much more than you need makes your glucose high." },
                ],
            },
            keyPoints: [
                "A glucose below 3.5mmol/L is a hypo. Treat it straight away with 15g of fast-acting carbs, like glucose tablets or a sugary drink. If your glucose is below 3.0mmol/L, have 20g.",
                "Check your glucose again after 15 minutes. If it is still below 4mmol/L, treat it again. Insulin that is still working can keep your glucose low.",
                "A glucose of 3.5 to 3.9mmol/L is below range, but it is not a hypo. Have 10g of carbs.",
                "Do not take a correction dose of insulin after a hypo.",
                "Having much more than you need can make your glucose high later. Think about why the hypo happened, so you can prevent the next one.",
            ],
        }
    },
]

/**
 * Returns all teaching scenarios, with events on the given day.
 * @param {Date} day - any time on the day of the scenarios
 */
export function getTeachingScenarios(day: Date): TeachingScenario[] {
    const at = (h: number, m = 0) =>
        new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m)
    return builders.map((build) => {
        const scenario = build(at)
        return {
            ...scenario,
            events: sortByTime(scenario.events),
            whatIfs: scenario.whatIfs.map((w) =>
                ({ ...w, events: sortByTime(w.events) })),
        }
    })
}
