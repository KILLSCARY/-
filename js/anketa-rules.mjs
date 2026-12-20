export const CAPITAL_OPTIONS = [
    "До 50.000 рублей",
    "50.000-100.000 рублей",
    "100-300 тысяч рублей",
    "300-500 тысяч рублей",
    "500.000 - 1.000.000 рублей",
    "1.000.000-3.000.000 рублей",
    "3–10 млн рублей",
    "Более 10 млн рублей",
];

export const EXPERIENCE_OPTIONS = [
    "Новичок, начинаю с нуля",
    "Я выпускник ваших курсов, хочу зарабатывать ещё больше",
];

export function isFullAnketa({ contact, anketa }) {
    if (!Array.isArray(anketa) || anketa.length !== 4) return false;
    if (!anketa.every(pair => Array.isArray(pair) && pair.length === 2 && typeof pair[1] === "string")) return false;
    const answers = new Map(anketa);
    const name = answers.get("Имя")?.trim();
    return !!name && name.length >= 2 && name.length <= 60 &&
        typeof contact === "string" && answers.get("Телефон") === contact &&
        /^\+\d{10,15}$/.test(contact.replace(/[\s()-]/g, "")) &&
        CAPITAL_OPTIONS.includes(answers.get("Текущий капитал")) &&
        EXPERIENCE_OPTIONS.includes(answers.get("Опыт в заработке"));
}
