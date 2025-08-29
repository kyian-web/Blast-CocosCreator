import GameField from "./GameField";

export default class Composer {
    public static GameField: GameField = null;

    public static hoverBtn(btn) {
        btn.on("mouseenter", function (event) {
            document.body.style.cursor = "pointer";
        });
        btn.on("mouseleave", function (event) {
            document.body.style.cursor = "auto";
        });
    }
}

(window as any).Composer = Composer;