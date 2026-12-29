const isOwner = (record, user) => String(record.Owner?.Id ?? record.Owner) === String(user.Id);

export const select = (record, user) => Boolean(user) && isOwner(record, user);
export const insert = (record, user) => Boolean(user);
export const update = (record, user) => Boolean(user) && isOwner(record, user);
export const remove = (record, user) => Boolean(user) && isOwner(record, user);
