const { ccclass, property } = cc._decorator;

@ccclass
export default class TilePrefab extends cc.Component {

    row: number = 0;
    col: number = 0;
    colorId: number = 0;

    start() {
        this.node.on("touchend", this.onClickBlock, this);
    }

    onClickBlock() {
        cc.director.emit("block-click", { row: this.row, col: this.col });
    }
}
