# ![Xrpt](logo300.png)

Wayback machine captured tweet downloader (WIP <sub>(did I say that already)</sub>)

To install dependencies:

```bash
bun install
```

To run:

```bash
bun start 322ahsiws
```

and get an output like:

```json
{
	"users": {
		"n1C9PTkpf,\"": {
			"bio": {
				"handle": "322ahsiws",
				"joined": "2016-09-24T21:37:13.000Z",
				"captime": "2017-04-05T03:01:58.000Z",
				"description": "...",
				"favourites_count": 2,
				"followers_count": [...],
				"friends_count": 13,
				"geo_enabled": false,
				"listed_count": [...],
				"location": null,
				"name": "322ahsiws",
				"statuses_count": [...],
				"verified": false,
				"url": "null"
			}
		}
	},
	"tweets": {
		"n1L+V?:g3rX": {
			"op": "n1C9PTkpf,\"",
			"date": "2017-04-05T08:16:57.661Z",
			"text": "darksouls 3",
			"src": "<a href=\"http://google.com\" rel=\"nofollow\">reeeee</a>",
			"capture": "https://web.archive.org/web/20170405081657js_/https://twitter.com/322ahsiws/status/849536322914189313",
			"captime": "2017-04-05T12:16:57.000Z",
			"format": "json"
		},
		"n1MwKEH=FrW": {
			"op": "n1C9PTkpf,\"",
			"date": "2017-04-22T02:46:57.658Z",
			"text": "why is",
			"src": "<a href=\"http://google.com\" rel=\"nofollow\">reeeee</a>",
			"capture": "https://web.archive.org/web/20170422024657js_/https://twitter.com/322ahsiws/status/855613869397618688",
			"captime": "2017-04-22T06:46:57.000Z",
			"format": "json"
		},
		"n1Mxflxx;A\"": {
			"op": "n1C9PTkpf,\"",
			"date": "2017-04-22T08:51:57.664Z",
			"text": "happy",
			"src": "<a href=\"http://google.com\" rel=\"nofollow\">reeeee</a>",
			"capture": "https://web.archive.org/web/20170422085157js_/https://twitter.com/322ahsiws/status/855705724680380416",
			"captime": "2017-04-22T12:51:57.000Z",
			"format": "json"
		},
		"n1Mzg(IVA\"": {
			"op": "n1C9PTkpf,\"",
			"date": "2017-04-22T21:36:57.662Z",
			"text": "im not as usual, don't forget",
			"src": "<a href=\"http://google.com\" rel=\"nofollow\">reeeee</a>",
			"capture": "https://web.archive.org/web/20170422213657js_/https://twitter.com/322ahsiws/status/855898243225575424",
			"captime": "2017-04-23T01:36:57.000Z",
			"format": "json"
		},
	}
}
```

Viewer GUI is planned.

This project was created using `bun init` in bun v1.1.12. [Bun](https://bun.sh) is a fast all-in-one JavaScript runtime.
