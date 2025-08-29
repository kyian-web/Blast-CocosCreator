import TilePrefab from "../prefabs/TilePrefab/TilePrefab";
import Composer from "./Composer";

const { ccclass, property } = cc._decorator;

type Move = { from: { row: number, col: number; }, to: { row: number, col: number; }; };

@ccclass
export default class GameField extends cc.Component {

    @property(cc.Node) startWindow: cc.Node = null;

    @property(cc.Node) Grid: cc.Node = null;
    @property(cc.Prefab) tilePrefab: cc.Prefab = null;
    @property([cc.SpriteFrame]) tileSprites: cc.SpriteFrame[] = [];

    @property(cc.Node) bg: cc.Node = null;

    COLUMNS: number = 9;
    ROWS: number = 9;

    tiles: TilePrefab[][];
    colors: number[][];
    originPosition: cc.Vec3;

    cellSpacingX: number = 1;
    cellSpacingY: number = 1;
    tilesSize: number = 98;

    isBusy: boolean = false;
    blastFadeDur = 0.12;
    fallDur = 0.15;
    spawnDur = 0.15;

    protected onLoad(): void {
        Composer.GameField = this;
        this.startOriginPosition();
    }

    protected start(): void {
        Composer.hoverBtn(this.startWindow.children[0]);

        cc.director.on("block-click", (e: { row: number, col: number; }) => {
            this.onClickBlock(e.row, e.col);
        }, this);

    }

    startGame(): void {
        this.closeStartWindow();
        this.initGrid();
    }

    closeStartWindow(): void {
        this.startWindow.active = false;
        document.body.style.cursor = "auto";
    }

    // Початкова позиція розмітки ==================
    startOriginPosition(): void {
        this.originPosition = new cc.Vec3(
            -(this.COLUMNS * this.tilesSize + (this.COLUMNS - 1) * this.cellSpacingX) / 2,
            -(this.ROWS * this.tilesSize + (this.ROWS - 1) * this.cellSpacingY) / 2,
        );
    }

    // Позиціювання тайлів ===================
    tilesPosition(row: number, col: number): cc.Vec3 {
        return new cc.Vec3(
            this.originPosition.x + col * (this.tilesSize + this.cellSpacingX) + this.tilesSize / 2,
            this.originPosition.y + row * (this.tilesSize + this.cellSpacingY) + this.tilesSize / 2,
        );
    }

    // Початкова розмітка =================
    initGrid(): void {
        this.tiles = Array.from({ length: this.ROWS }, () => Array(this.COLUMNS).fill(null));
        this.colors = Array.from({ length: this.ROWS }, () => Array(this.COLUMNS).fill(-1));

        this.Grid.removeAllChildren();

        for (let row = 0; row < this.ROWS; row++) {
            for (let col = 0; col < this.COLUMNS; col++) {
                const tile = cc.instantiate(this.tilePrefab);
                const tileComponent = tile.getComponent(TilePrefab);
                this.Grid.addChild(tile);

                tileComponent.row = row;
                tileComponent.col = col;
                tileComponent.node.zIndex = tileComponent.row;
                tileComponent.colorId = Math.floor(Math.random() * this.tileSprites.length);
                tile.children[0].getComponent(cc.Sprite).spriteFrame = this.tileSprites[tileComponent.colorId];
                tile.setPosition(this.tilesPosition(row, col));

                this.tiles[row][col] = tileComponent;
                this.colors[row][col] = tileComponent.colorId;
            }
        }

        this.bg.height = (this.tileSprites[0].getOriginalSize().height + this.cellSpacingY + 2) * this.ROWS;
    }

    // Перевірка кліка по тайлу =============
    inBounds(row: number, col: number): boolean {
        return row >= 0 && col >= 0 && row < this.ROWS && col < this.COLUMNS;
    }

    // Отримання групи тайлів ===============
    getGroup(row: number, col: number): Array<{ row: number, col: number; }> {
        if (!this.inBounds(row, col)) return [];
        const target = this.colors[row][col];
        if (target < 0) return [];

        const visited = Array.from({ length: this.ROWS }, () => Array(this.COLUMNS).fill(false));
        const stack = [{ row, col }];
        const group = [];

        while (stack.length) {
            const pos = stack.pop()!;
            if (!this.inBounds(pos.row, pos.col)) continue;
            if (visited[pos.row][pos.col]) continue;
            if (this.colors[pos.row][pos.col] !== target) continue;
            visited[pos.row][pos.col] = true;
            group.push(pos);

            stack.push({ row: pos.row + 1, col: pos.col });
            stack.push({ row: pos.row - 1, col: pos.col });
            stack.push({ row: pos.row, col: pos.col + 1 });
            stack.push({ row: pos.row, col: pos.col - 1 });
        }

        return group;
    }

    // Клік по тайлу =============
    onClickBlock(row: number, col: number): void {
        if (this.isBusy) return;

        const group = this.getGroup(row, col);
        if (group.length < 2) {
            const tile = this.tiles[row][col];
            if (tile) {
                cc.tween(tile.node)
                    .to(0.06, { scale: 1.08 })
                    .to(0.06, { scale: 1 })
                    .start();
            }
            return;
        }
        this.blastGroup(group);
    }

    // Видалення групи ===============
    blastGroup(group: Array<{ row: number, col: number; }>): void {
        this.isBusy = true;

        let pending = 0;
        for (const { row, col } of group) {
            const tile = this.tiles[row][col];
            if (!tile) continue;

            this.tiles[row][col] = null;
            this.colors[row][col] = -1;

            pending++;
            cc.tween(tile.node)
                .to(this.blastFadeDur, { opacity: 0, scale: 0.2 })
                .call(() => {
                    tile.node.destroy();
                    pending--;
                    if (pending === 0) {
                        this.afterRemoveFallAndRefill();
                    }
                })
                .start();
        }

        // console.log("colors = ", this.colors);

        if (group.length === 0) {
            this.isBusy = false;
        }
    }

    // Падіння тайлів після зникнення ==============
    afterRemoveFallAndRefill(): void {
        const moves = this.compressDown();
        // console.log("moves = ", moves);

        let moving = 0;
        for (const m of moves) {
            const tile = this.tiles[m.to.row][m.to.col];
            if (!tile) continue;
            moving++;
            cc.tween(tile.node)
                .to(this.fallDur, { position: this.tilesPosition(m.to.row, m.to.col) })
                .call(() => {
                    moving--;
                    if (moving === 0) {
                        this.spawnNewTiles();
                    }
                })
                .start();
        }

        if (moves.length === 0) {
            this.spawnNewTiles();
        }
    }

    // Падіння тайлів до низу ===================
    compressDown(): Move[] {
        const moves: Move[] = [];

        for (let col = 0; col < this.COLUMNS; col++) {
            let write = 0;
            for (let row = 0; row < this.ROWS; row++) {
                if (this.colors[row][col] >= 0) {
                    if (row !== write) {
                        this.colors[write][col] = this.colors[row][col];
                        this.colors[row][col] = -1;

                        const comp = this.tiles[row][col];
                        this.tiles[write][col] = comp;
                        this.tiles[row][col] = null;

                        if (comp) {
                            comp.row = write;
                            comp.col = col;
                            comp.node.zIndex = comp.row;
                        }

                        moves.push({ from: { row: row, col: col }, to: { row: write, col: col } });
                    }
                    write++;
                }
            }
        }

        return moves;
    }

    // Дозаповнення пустих клітин НОВИМИ тайлами =====================
    spawnNewTiles(): void {
        const topY = this.originPosition.y + (this.ROWS - 1) *
            (this.tilesSize + this.cellSpacingY) +
            this.tilesSize / 2 + this.tilesSize * 1.2;
        const spawned: cc.Node[] = [];

        for (let row = this.ROWS - 1; row >= 0; row--) {
            for (let col = 0; col < this.COLUMNS; col++) {
                if (this.colors[row][col] >= 0) continue;

                const node = cc.instantiate(this.tilePrefab);
                const comp = node.getComponent(TilePrefab);
                this.Grid.addChild(node);

                comp.row = row;
                comp.col = col;
                comp.colorId = Math.floor(Math.random() * this.tileSprites.length);
                node.children[0].getComponent(cc.Sprite).spriteFrame = this.tileSprites[comp.colorId];
                comp.node.zIndex = comp.row;

                node.position = new cc.Vec3(
                    this.originPosition.x + col * (this.tilesSize + this.cellSpacingX) + this.tilesSize / 2,
                    topY
                );
                node.opacity = 0;

                this.tiles[row][col] = comp;
                this.colors[row][col] = comp.colorId;

                spawned.push(node);
            }
        }

        let pending = spawned.length;
        if (pending == 0) {
            this.isBusy = false;
            return;
        }

        for (const node of spawned) {
            const comp = node.getComponent(TilePrefab);

            cc.tween(node)
                .to(this.spawnDur, {
                    position: this.tilesPosition(comp.row, comp.col),
                    opacity: 255
                })
                .call(() => {
                    pending--;
                    if (pending === 0) {
                        this.isBusy = false;
                    }
                })
                .start();
        }
    }

    // Перемішати тайли =================
    shuffleTilesPositions(): void {
        const coords: Array<{ row: number, col: number; }> = [];

        for (let row = 0; row < this.ROWS; row++) {
            for (let col = 0; col < this.COLUMNS; col++) {
                coords.push({ row, col });
            }
        }

        for (let i = 0; i < coords.length; i++) {
            const j = Math.floor(Math.random() * (i + 1));
            [coords[i], coords[j]] = [coords[j], coords[i]];
        }

        const oldTiles = this.tiles.map(row => row.slice());
        const oldColors = this.colors.map(row => row.slice());

        let k = 0;
        for (let row = 0; row < this.ROWS; row++) {
            for (let col = 0; col < this.COLUMNS; col++) {
                const src = coords[k++];
                const comp = oldTiles[src.row][src.col];
                const colorId = oldColors[src.row][src.col];

                this.tiles[row][col] = comp;
                this.colors[row][col] = colorId;

                if (comp) {
                    comp.row = row;
                    comp.col = col;
                    comp.colorId = colorId;
                    comp.node.zIndex = comp.row;

                    comp.node.children[0].getComponent(cc.Sprite).spriteFrame = this.tileSprites[colorId];

                    cc.tween(comp.node)
                        .to(0.15, { position: this.tilesPosition(row, col) })
                        .start();
                }

            }
        }

    }

}
