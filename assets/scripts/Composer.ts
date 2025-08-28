import GameField from "./GameField";

export default class Composer {
    public static GameField: GameField = null;
}

(window as any).Composer = Composer;