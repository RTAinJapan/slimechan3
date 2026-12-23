import type {Game, VoteOverrides, Voting} from "./types";

// 〆たかどうか。アプリでの操作（override）がシートの初期値より優先される。
export const isVoteClosed = (
	voting: Voting,
	overrides: VoteOverrides | undefined,
): boolean => overrides?.[voting.key] ?? voting.closed ?? false;

export const countOpenVotes = (
	game: Game,
	overrides: VoteOverrides | undefined,
): number => game.votings.filter((v) => !isVoteClosed(v, overrides)).length;

// 投票〆のキーに対応するTrackerのbid idを、シートに載っている投票から探す。
export const findVoteBidId = (games: Game[], key: string): number | undefined =>
	games.flatMap((g) => g.votings).find((v) => v.key === key)?.bidId;
