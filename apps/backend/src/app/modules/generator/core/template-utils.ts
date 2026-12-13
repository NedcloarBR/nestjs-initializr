/** The items when the condition holds, nothing otherwise: for lists of optional lines in templates */
export const when = <T>(condition: boolean, ...items: T[]): T[] => (condition ? items : []);
