export const PARALLEL_LIMIT = 32;

interface MapParams<Item, Value> {
	itemList: Item[];
	map: (item: Item) => Promise<Value>;
}

interface MapState<Value> {
	next: number;
	valueList: Value[];
}

const runInTurn = async <Item, Value>(
	state: MapState<Value>,
	params: MapParams<Item, Value>,
): Promise<void> => {
	while (state.next < params.itemList.length) {
		const position = state.next;
		state.next += 1;
		state.valueList[position] = await params.map(params.itemList[position]);
	}
};

export const mapInParallel = async <Item, Value>(
	itemList: Item[],
	map: (item: Item) => Promise<Value>,
): Promise<Value[]> => {
	const params = { itemList, map };
	const state: MapState<Value> = { next: 0, valueList: [] };
	const runnerCount = Math.min(PARALLEL_LIMIT, itemList.length);
	await Promise.all(
		Array.from({ length: runnerCount }, () => runInTurn(state, params)),
	);
	return state.valueList;
};
