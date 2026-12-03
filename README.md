# ego-plugin-taobao

An [ego-browser](https://github.com/citrolabs/ego-lite) site plugin for Taobao.

| Command  | Returns                                                       |
| -------- | ------------------------------------------------------------- |
| `search` | One page of search results: title, price, sales, shop, link   |

```js
const { items } = await page.runPlugin("taobao/search", { query: "机械键盘", sort: "sales" });
```

## Install

Ask your Agent to install it, or run:

```js
await installPlugin("github:joway/ego-plugin-taobao", { allowThirdParty: true });
```

To develop, clone this repository into `~/.ego-browser/plugins/local/`.
Local plugins take precedence over installed ones and reload when edited.
