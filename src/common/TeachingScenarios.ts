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
    /**
     * where the right answer comes from: "simulation" (the default) if it is
     * the choice with the best result in the simulation, which a unit test
     * checks; "course" if the simulation cannot show it (e.g. the effect of
     * alcohol on the liver, ketones), so the answer is what courses teach
     */
    basis?: "simulation" | "course"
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
    /**
     * how well insulin works for the virtual person on this day, 1 being
     * usual (e.g. 0.6 when unwell); see InsulinSensitivity
     */
    insulinSensitivity?: number
    /**
     * whether the simulation cannot show the main effect of the scenario
     * (e.g. alcohol: no hypo hours later). Then a higher time in range does
     * not mean safer: results are not called better or worse, and a warning
     * is shown with them.
     */
    simulationLimited?: boolean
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

/**
 * the same time of day on the day before (by the calendar, so that it is
 * the same clock time on the days the clocks change)
 */
const theNightBefore = (time: Date): Date =>
    new Date(time.getFullYear(), time.getMonth(), time.getDate() - 1,
        time.getHours(), time.getMinutes())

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

    (at) => {
        // sources: W3 p47 to p55 (alcohol and health, DAFNE advice, reducing
        // hypo risk, drinks with carbs, tips for drinking safely) and W3 p61
        // to p62 (worked answers for Sarah and Peter: 1 pint needs no action;
        // 3 pints, 6 CP: 1 to 2 units or half the usual ratio, reduce the
        // next background insulin by 10 to 20%, no correction)
        //
        // The model has no alcohol effect. It shows only the first rise from
        // the carbs in the beer (60g; the glucose before bed is what the model
        // gives, about 13.8mmol/L, where the workbook says 13). A change with
        // the full usual dose is left out on purpose: in the model it gives the
        // best result, because the model cannot show the liver effect that
        // makes it dangerous.
        const logged = [
            glucose(at(17, 15), 5.6),
            carbs(at(17, 30), 60, 120),
            glucose(at(22), 13.8),
            glargine(at(22), 16),
        ]
        // with a dose for the beer, the glucose before bed is no longer 13.8
        const beforeBed = logged.filter((e) => !(e.type === "glucose" && e.time.getHours() === 22))
        return {
            id: "alcohol",
            simulationLimited: true,
            title: "Drinking alcohol",
            goal: "How alcohol can cause a hypo hours later, and what to do before bed.",
            story: "Peter has 3 pints of lager with friends after work, from 5:30pm to 7:30pm. That is 6 units of alcohol and about 60g of carbs (6 carb portions, or CP). He does not take any insulin for the beer. At 10pm, before bed, his glucose is 13.8mmol/L.",
            events: logged,
            whatIfs: [
                {
                    label: "1 to 2 units for the beer",
                    description: "Peter takes 2 units of quick-acting insulin when he starts drinking, to slow the rise.",
                    events: sortByTime([...beforeBed, bolus(at(17, 30), 2)]),
                },
                {
                    label: "Half the usual dose for the beer",
                    description: "Peter counts the carbs in the beer and takes half his usual dose for them: 3 units.",
                    events: sortByTime([...beforeBed, bolus(at(17, 30), 3)]),
                },
            ],
            quiz: {
                question: "It is 10pm and Peter's glucose is 13.8mmol/L after 3 pints of lager. What should he do?",
                basis: "course",
                answers: [
                    { text: "Take a correction dose, as he would on any other night", correct: false,
                        feedback: "Not quite. Do not take a correction dose after drinking alcohol. Alcohol can cause a hypo in the night, even when your glucose is high at bedtime." },
                    { text: "Do not take a correction dose. Check his glucose before bed and in the night, and think about taking 10 to 20% less background insulin", correct: true,
                        feedback: "Right. Alcohol makes a hypo more likely, up to 24 hours later. After more than 2 drinks, courses suggest less background insulin, or extra carbs with less or no quick-acting insulin." },
                    { text: "Skip his background insulin, because he has been drinking", correct: false,
                        feedback: "Not quite. Never stop taking your background insulin. You may need a little less, but not none." },
                ],
            },
            keyPoints: [
                "Alcohol makes it harder for your liver to release glucose. A hypo is more likely, including a delayed hypo up to 24 hours later.",
                "One pint of lager, which is 2 units of alcohol, needs no action. Your glucose may rise a little.",
                "Beer, lager and cider have carbs, so your glucose can rise at first. After more than 2 drinks, some people take 1 to 2 units, or half the usual dose for the carbs. Keep checking.",
                "After more than 2 drinks, take 10 to 20% less background insulin next time. Or eat extra carbs with less or no quick-acting insulin.",
                "Do not take a correction dose after drinking alcohol. Check your glucose before bed and in the night. Never stop your background insulin.",
                "Carry hypo treatment, and carry ID in case a hypo is mistaken for being drunk. Go out with someone who knows you have diabetes.",
            ],
            modelNote: "The simulation cannot show what alcohol does to your liver, so it cannot show a hypo hours later. It shows only the first rise from the carbs in the beer. In real life, your glucose can fall much lower, up to 24 hours later. Do not use these charts to decide how much insulin to take for alcohol.",
        }
    },

    (at) => {
        // sources: W4 p29 to p33 (ketones and being unwell, DKA, getting
        // help, the ketone and illness guidelines, minor illness: corrections
        // no more often than every 4 hours), W4 p35 (the illness setting of a
        // bolus calculator adds 20% in the example), W4 p42 to p43 (when to get
        // help, fluids), W4 p62 to p63 (worked answers for Rebecca and Matt:
        // never stop background insulin, fluids, check ketones), W2 p62
        //
        // The virtual person is unwell all day: insulin works about 60% as
        // well as usual (see InsulinSensitivity). There is no ketone model,
        // so ketones and the supplemental doses for severe illness are not
        // simulated; the quiz is answered from the course.
        const logged = [
            glucose(at(8), 5.6),
            carbs(at(8), 60), bolus(at(8), 6),
            carbs(at(12, 30), 60), bolus(at(12, 30), 6),
            carbs(at(18), 60), bolus(at(18), 6),
            glargine(at(22, 30), 16),
        ]
        const withoutBolus = (events: PatientEvent[]) =>
            events.filter((e) => e.type !== "bolus")
        const mealDoses = (units: number) => [
            bolus(at(8), units), bolus(at(12, 30), units), bolus(at(18), units),
        ]
        const corrections = (a: number, b: number, c: number) => [
            bolus(at(12, 30), a), bolus(at(18), b), bolus(at(22, 30), c),
        ]
        return {
            id: "illness",
            title: "Being unwell (minor illness)",
            goal: "How being unwell changes your insulin needs, and why you check ketones first.",
            story: "You wake up with a cold and aching muscles. Your glucose is 5.6mmol/L and your ketones are 0.4mmol/L, which is below 1.5. When you are unwell, insulin works less well. Today you take your usual dose at each meal, and no corrections.",
            insulinSensitivity: 0.6,
            events: logged,
            whatIfs: [
                {
                    label: "20% more insulin at meals",
                    description: "You use the illness setting on your bolus calculator, which adds 20%. You take 7 units instead of 6 at each meal.",
                    events: sortByTime([...withoutBolus(logged), ...mealDoses(7)]),
                },
                {
                    label: "Corrections before meals and bed",
                    description: "You take your usual meal doses and a correction of 3 units before lunch and dinner, and 3 units at bedtime. They are more than 4 hours apart.",
                    events: sortByTime([...logged, ...corrections(3, 3, 3)]),
                },
                {
                    label: "20% more, with corrections",
                    description: "You take 7 units at each meal. You also take 3 units before lunch and dinner, and 2 units at bedtime.",
                    events: sortByTime([...withoutBolus(logged), ...mealDoses(7), ...corrections(3, 3, 2)]),
                },
            ],
            quiz: {
                question: "You wake up feeling unwell. Your glucose is 5.6mmol/L, which is in range. What should you do first?",
                basis: "course",
                answers: [
                    { text: "Nothing yet, because your glucose is in range", correct: false,
                        feedback: "Not quite. Ketones can start before your glucose is high. At the first sign of feeling unwell, follow your illness guidelines, even if your glucose is in range." },
                    { text: "Check your blood ketones as well as your glucose, and follow your illness guidelines", correct: true,
                        feedback: "Right. If your ketones are 1.5mmol/L or more, follow your severe illness guidelines. Get medical help if they do not fall within 6 hours, or if you vomit, breathe in an unusual way or have stomach pain." },
                    { text: "Skip your background insulin until you can eat", correct: false,
                        feedback: "Not quite. Never stop your background insulin. When you are unwell, you often need more insulin, not less." },
                ],
            },
            keyPoints: [
                "When you are unwell, your body often needs more insulin than usual. Without it, your body makes ketones.",
                "At the first sign of feeling unwell, check your glucose and your blood ketones, even if your glucose is in range. Check again if you vomit, or if your glucose is often above 13mmol/L.",
                "Never stop your background insulin. Keep taking it, even if you are not eating.",
                "Insulin may work less well, so a correction may lower your glucose less than usual. Take corrections before meals and before bed, no more often than every 4 hours. Check again 2 hours later.",
                "Drink at least half a cup of sugar-free fluids every hour. If you cannot eat, drink fluids with fast-acting carbs, like fruit juice.",
                "If your ketones are 1.5mmol/L or more, follow your severe illness guidelines. Get medical help if they do not fall in 6 hours. Call an ambulance if you are not sure.",
                "Do not keep taking extra insulin when you are well again. Ask your diabetes team how to go back to your usual doses.",
            ],
            modelNote: "Your usual doses leave your glucose high. The simulation cannot show ketones, which need a blood test. When you are well again, insulin works as usual, and the larger doses shown here would be too much.",
        }
    },

    (at) => {
        // sources: W3 p11 (background insulin is assessed overnight and by
        // day), W4 p29 to p33 (never stop background insulin; ketones when
        // insulin is missing), W4 p42 (when to get help)
        //
        // The day starts with the bedtime check the evening before, so that
        // the night without the injection is part of the day. The simulation
        // assumes earlier injections only before the day starts, and takes
        // them from this day for every change (see LoggedDoses).
        //
        // A change with the dose taken late is left out on purpose: the
        // workbooks give no rule for it, and the result would rest on the
        // coarse release profile of the background insulin.
        const night = theNightBefore(at(22))
        const meals = [
            carbs(at(8), 60), bolus(at(8), 6),
            carbs(at(12, 30), 60), bolus(at(12, 30), 6),
            carbs(at(18), 60), bolus(at(18), 6),
            glargine(at(22), 16),
        ]
        const logged = [
            glucose(night, 5.6),
            glucose(at(7, 30), 9.5),
            ...meals,
        ]
        return {
            id: "missed-background",
            title: "A missed background insulin dose",
            goal: "Why you need background insulin between meals and at night. Mealtime insulin cannot do that job.",
            story: "You go to bed at 10pm with a glucose of 5.6mmol/L. You forget your background insulin. The next day you eat as usual and take your usual 6 units at each meal. At 7:30am your glucose is already 9.5mmol/L.",
            events: logged,
            whatIfs: [
                {
                    label: "The usual background dose",
                    description: "You take your usual 16 units of background insulin at 10pm, before bed.",
                    // the morning reading is the one of the missed dose
                    events: sortByTime([glucose(night, 5.6), glargine(night, 16), ...meals]),
                },
                {
                    label: "More insulin at meals",
                    description: "You take 9 units instead of 6 at each meal, to bring your glucose down.",
                    events: sortByTime([
                        ...logged.filter((e) => e.type !== "bolus"),
                        bolus(at(8), 9), bolus(at(12, 30), 9), bolus(at(18), 9),
                    ]),
                },
            ],
            quiz: {
                question: "Your background insulin was missed last night. What keeps your glucose in range the next day?",
                answers: [
                    { text: "Your usual background dose, taken at bedtime", correct: true, whatIf: "The usual background dose",
                        feedback: "Right. With the background dose your glucose stays in range nearly all day, with the same insulin at meals." },
                    { text: "Larger doses at each meal instead", correct: false, whatIf: "More insulin at meals",
                        feedback: "Not quite. The peaks after meals are lower, but your glucose still runs high between them. Mealtime insulin only works for a few hours." },
                    { text: "Nothing different, because your mealtime doses are right", correct: false,
                        feedback: "Not quite. Your glucose climbs overnight and stays above 10mmol/L for most of the day, even though every meal dose matches the carbs." },
                ],
            },
            keyPoints: [
                "Background insulin works slowly, all day and all night. It holds your glucose steady between meals and while you sleep.",
                "Mealtime insulin cannot do that job. It works for a few hours, around the carbs you eat.",
                "Without background insulin your glucose climbs, even when every mealtime dose matches the carbs.",
                "Never stop your background insulin, even if you are not eating.",
                "Without background insulin your body can make ketones. Check your ketones if your glucose stays high, or if you feel unwell.",
                "If you miss a dose, or take it late, ask your diabetes team what to do. Two doses close together can overlap and cause a hypo.",
            ],
            modelNote: "The day starts with the bedtime check the evening before, so the chart shows the night without the injection. The simulation cannot show ketones, which need a blood test. A missed background dose can make you very unwell, and the chart cannot show that.",
        }
    },

    (at) => {
        // sources: W3 p9 to p29 (assessing and adjusting the background
        // insulin dose: wait for a pattern, adjust by 10 to 20% at a time,
        // when not to assess), W4 p21 (hypo treatment: 15g, check again after
        // 15 minutes, treat again if still below 4.0)
        //
        // The workbook assesses a once-daily dose mainly overnight. This
        // virtual person falls little overnight with 20 units (5.6 at
        // bedtime, 4.7 before breakfast); the fall shows by day when lunch
        // is missed. Educators confirm that this is a fair picture (#24).
        //
        // The day starts with the bedtime injection, so that the dose acting
        // through the day is in the timeline. 20 units is too many for this
        // virtual person; 16 units is 20% less.
        const night = theNightBefore(at(22))
        const day = (units: number, middle: PatientEvent[]) => sortByTime([
            glucose(night, 5.6), glargine(night, units),
            carbs(at(8), 60), bolus(at(8), 6),
            ...middle,
            carbs(at(18), 60), bolus(at(18), 6),
            glargine(at(22), units),
        ])
        // treated as the hypo scenario teaches: 15g, and 15g more when the
        // glucose is still below 4 after 15 minutes
        const hypo = [
            glucose(at(15, 45), 3.3), carbs(at(15, 45), 15, 5),
            glucose(at(16), 3.3), carbs(at(16), 15, 5),
        ]
        const lunch = [carbs(at(13), 60), bolus(at(13), 6)]
        return {
            id: "too-much-background",
            title: "Too much background insulin",
            goal: "How too much background insulin shows up when a meal is late or missed.",
            story: "You take 20 units of background insulin before bed. The next day you are busy and skip lunch. At 3:45pm you feel shaky. Your glucose is 3.3mmol/L, so you have 15g of fast-acting carbs. After 15 minutes it is still 3.3, so you have 15g more.",
            events: day(20, hypo),
            whatIfs: [
                {
                    label: "Less background insulin",
                    description: "You take 16 units of background insulin instead of 20. You still skip lunch.",
                    events: day(16, []),
                },
                {
                    label: "Lunch as usual",
                    description: "You take the same 20 units, and you have your usual lunch of 60g with 6 units.",
                    events: day(20, lunch),
                },
            ],
            quiz: {
                question: "You skipped lunch and had a hypo in the afternoon. Which plan keeps your glucose in range, day and night?",
                answers: [
                    { text: "Less background insulin, agreed with your diabetes team", correct: true, whatIf: "Less background insulin",
                        feedback: "Right. With 4 units less background insulin your glucose stays in range all day, even with no lunch." },
                    { text: "The same dose, and never skip lunch", correct: false, whatIf: "Lunch as usual",
                        feedback: "Not quite. Lunch hides the problem during the day. By the end of the night your glucose is below 4mmol/L again." },
                    { text: "The same dose, and treat the hypo when it comes", correct: false,
                        feedback: "Not quite. You treat the hypo twice before your glucose comes back above 4mmol/L. It will come back on the next day you miss a meal." },
                ],
            },
            keyPoints: [
                "Background insulin should hold your glucose steady when you are not eating.",
                "If your glucose falls when a meal is late or missed, your background dose may be too large.",
                "Eating to cover too much background insulin is not a fix. The hypo comes back on a day when you cannot eat.",
                "Treat a hypo with 15g of fast-acting carbs. Check again after 15 minutes, and treat again if your glucose is still below 4mmol/L.",
                "Look for a pattern over several days before you change anything. One day is not a pattern.",
                "Only change a background dose with your diabetes team. Your course teaches how to check it, mostly from your glucose overnight.",
            ],
            modelNote: "Everyone needs a different amount of background insulin. The 20 units here are too many for this virtual person. The same dose may be right for someone else, so this is not a guide to your own dose. In this simulation a smaller breakfast dose would also stop this hypo, so one day cannot tell you which dose to change.",
        }
    },

    (at) => {
        // sources: W1 p25 to p33 (counting carbs, carb portions, weighing
        // food against a reference amount), W3 p5 to p7 (look for a pattern
        // before changing a dose), W4 p21 (hypo treatment: 15g, 20g below
        // 3.0, check again after 15 minutes), W2 p33 (treat a hypo before a
        // meal, then take the usual dose)
        //
        // Dinner is at 7pm, so that the low of the change with too many
        // units comes before the meal and is treated first.
        const day = (lunchUnits: number, extra: PatientEvent[] = []) => sortByTime([
            glucose(at(7, 30), 5.6),
            carbs(at(8), 60), bolus(at(8), 6),
            carbs(at(13), 80), bolus(at(13), lunchUnits),
            ...extra,
            carbs(at(19), 60), bolus(at(19), 6),
            glargine(at(22), 16),
        ])
        return {
            id: "carb-counting",
            title: "Misjudging the carbs in a meal",
            goal: "How the carbs you count change your dose, and what a wrong count looks like on the chart.",
            story: "You have a big plate of pasta for lunch. You count it as 40g of carbs (4 carb portions, or CP) and take 4 units. The plate really holds 80g (8 CP). Your other meals are counted correctly.",
            events: day(4),
            whatIfs: [
                {
                    label: "The right count: 8 units",
                    description: "You count the pasta as 80g and take 8 units.",
                    events: day(8),
                },
                {
                    label: "Counted a little low: 6 units",
                    description: "You count the pasta as 60g and take 6 units.",
                    events: day(6),
                },
                {
                    label: "Counted too high: 12 units",
                    description: "You count the pasta as 120g and take 12 units. Just after 6pm your glucose is 3.4mmol/L, so you have 15g of fast-acting carbs. After 15 minutes it is 2.9, so you have 20g more before dinner.",
                    events: day(12, [
                        glucose(at(18, 5), 3.4), carbs(at(18, 5), 15, 5),
                        glucose(at(18, 20), 2.9), carbs(at(18, 20), 20, 5),
                    ]),
                },
            ],
            quiz: {
                question: "The pasta really holds 80g of carbs. Which dose keeps your glucose in range for most of the afternoon?",
                answers: [
                    { text: "8 units, matching the 80g you really ate", correct: true, whatIf: "The right count: 8 units",
                        feedback: "Right. The dose matches the carbs, so your glucose comes back into range within a few hours of lunch." },
                    { text: "6 units, for a count of 60g", correct: false, whatIf: "Counted a little low: 6 units",
                        feedback: "Not quite. A smaller miscount is a smaller problem, but your glucose still stays above 10mmol/L for over 2 hours after lunch." },
                    { text: "4 units, as you counted", correct: false,
                        feedback: "Not quite. With half the insulin the meal needs, your glucose stays above 10mmol/L until about 6pm." },
                ],
            },
            keyPoints: [
                "Your dose follows the carbs you count, so the count matters as much as the dose.",
                "Counting too low leaves your glucose high for hours after the meal.",
                "Counting too high can cause a hypo, hours after the meal. Treat it before your next meal.",
                "Weigh or measure the foods you eat often, and use the carb lists from your course.",
                "If your glucose is often high after the same meal, check the carb count before you change your dose.",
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
