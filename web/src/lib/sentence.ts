/** Ends with a period, unless it already ends with a mark of its own: "It means Hello." but "It means How are you?" */
export const sentence = (text: string) => (/[.?!…]$/.test(text) ? text : `${text}.`);
