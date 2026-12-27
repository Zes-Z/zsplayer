# ZsPlayer

无框架、无运行时依赖的原生 Web Component 音乐播放器。音频放在使用者网站的 `public/music` 中，播放器不包含音乐资源。

## 命令行

在博客项目根目录执行（本地安装后使用 `pnpm exec`）：

```sh
pnpm exec zsply init  # 创建 public/music、setting.json 和 data.json
pnpm exec zsply cre   # 扫描音频并更新 data.json
pnpm exec zsply dele  # 确认后删除整个 public/music，包括音频和配置
```

`init` 不覆盖已有文件。`setting.json` 是预留的用户配置文件，目前为空，播放器尚未读取其中的设置。`cre` 根据根目录及歌单文件夹生成索引，不会修改配置文件。`dele` 会永久删除音乐目录及其中所有内容；非交互环境可使用 `pnpm exec zsply dele --yes`。删除后可再次运行 `init`。

## 在博客中使用

```sh
pnpm add zsplayer
```

此命令需要先将 `zsplayer` 发布到 npm；本地开发可使用 `pnpm add /组件目录/zsplayer-0.1.0.tgz` 安装打包文件。
在组件仓库中运行 `npm pack` 可生成该文件，打包时会编译 TypeScript。

在项目入口导入组件，然后在页面中放置标签：

```js
import 'zsplayer';
```

在服务端渲染项目中，请仅在浏览器端加载（例如 `if (typeof window !== 'undefined') await import('zsplayer')`）。

```html
<zs-player src="/music/data.json" lang="zh"></zs-player>
```

浏览器不能读取服务器上的目录列表，因此需要在宿主项目的开发和构建命令前扫描一次。将扫描命令放到博客自身的开发和构建命令之前。例如，使用 Vite 的项目可以这样配置（其他项目请替换为原有命令）：

```json
{
  "scripts": {
    "dev": "zsply cre && vite",
    "build": "zsply cre && vite build"
  }
}
```

配置上述脚本后，运行 `pnpm dev` 或 `pnpm build` 时会扫描 `public/music` 并生成 `public/music/data.json`。添加或删除歌曲后需重新运行扫描命令，或者重启开发服务器。安装包本身不会修改宿主文件；pnpm 的依赖安装脚本也可能被禁用，因此不能依赖安装时扫描。也可手动运行 `pnpm exec zsply cre`。使用非根路径部署时，将 `src` 设置为正确的歌单地址。

根目录音频归入默认歌单，子文件夹各自成为歌单，支持嵌套目录。支持 mp3、m4a、aac、ogg、opus、wav、flac、webm；实际可播放格式取决于浏览器。同名 `.lrc` 和同名或文件夹内的 `cover.jpg/png/webp/svg` 会自动关联。现有歌单中相同 URL 的标题、艺术家、版权等元数据会保留，目录内容决定最终曲目列表。

播放器和歌单按「歌名 · 歌手」显示。扫描时默认用文件名作歌名，遇到 `歌手 - 歌名.mp3` 会拆出 `artist` 和 `title`。仅识别一个两侧带空格的 ` - ` 分隔符，`01 - 歌名.mp3` 这类以数字开头的曲序保留原样。旧歌单中歌手为空且标题仍是原文件名（不含扩展名）的曲目也适用。可在 `data.json` 中填写 `title` 和 `artist` 指定显示内容。

`lang` 支持 `zh`、`en`、`ja`、`fr`，`theme` 支持 `light`、`dark`。可通过 `--zp-accent`、`--zp-bg`、`--zp-text`、`--zp-muted`、`--zp-border` 自定义颜色，使用 CSS 的 `right`、`bottom` 定位。播放器使用 Shadow DOM 和原生 Audio。

TypeScript 项目可从 `zsplayer` 导入 `ZsPlayer`、`Manifest`、`Playlist`、`Track` 和 `TrackChangeEvent` 类型。切歌时组件会派发 `zsplayer:trackchange` 事件，曲目信息位于 `event.detail.track`。修改 `src` 会重新加载歌单。

## 本地展示

```sh
npm ci
npm run dev
npm run check
npm run build
npm run preview
```

需要 Node.js 22 或更高版本。开发服务器动态扫描 `public/music`，默认地址为 [localhost:5178](http://localhost:5178)。可用 `PORT` 修改端口，也可在开发和构建时用 `MUSIC_DIR` 指定音乐目录。开发服务器启动时会编译 TypeScript。编辑 TypeScript 时可另开终端运行 `npm run watch`；开发服务器会在刷新页面时读取最新的 `src/zs-player.css` 与默认封面，不必重复编译。构建生成的 `dist/` 可直接静态部署，`npm run preview` 会预览该目录。

| 操作 | 桌面端 | 触屏设备 |
| --- | --- | --- |
| 播放或暂停 | 点击圆盘 | 轻点圆盘 |
| 展开或收起 | 鼠标移入或移出 | 左滑展开，右滑收起 |
| 锁定或解锁当前样式 | 右键点击圆盘 | 长按圆盘 |
| 打开歌单和播放模式菜单 | 右键点击歌名或歌词 | 长按歌名或歌词 |

上一首、下一首按钮位于进度条旁。播放器支持歌词同步和键盘操作，使用系统或浏览器控制的默认音量。

播放器代码及默认封面采用 MIT 许可。示例音频的许可与署名见 `public/music/CREDITS.md`。
