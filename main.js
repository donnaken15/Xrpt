
import {readFileSync, writeFileSync, mkdirSync} from 'fs';
import {compress, decompress} from 'lzma-native';
import {extname, basename, dirname} from 'path';
import {deserialize, serialize} from 'bun:jsc';
import {sleep, sleepSync} from 'bun';
import {parseFromString} from 'dom-parser';
import inspect from 'util';
import mime from 'mime/lite';
import {'stringify' as q} from 'querystring';
const readline = require('readline');
'use strict';

const [log, error] = [console.log, console.error];

//writeFileSync("test.xz", await compress(Buffer(64), {check:lzma.CHECK_SHA256, preset:9, synchronous:true, dict_size: 1024*1024*128, blockSize:1024*1024*64}));

import {$} from 'bun';
console.log((await $`clear`.text())); // default clear func from --watch/--hot doesn't scroll back to the top

const assert = (o,m="Object not valid.") => {
	if (typeof o === 'undefined' || o === undefined || o === null || o === false)
		throw m;
};

var user_target = null;
if (process.argv.length > 2)
	user_target = process.argv[2];
else
{
	if (global.inp)
		global.inp.close();
	global.inp = readline.createInterface(process.stdin, process.stdout);
	const inp = global.inp;
	inp.setPrompt("Enter username: ");
	inp.prompt();
	inp.on('line', (u) => {
		user_target = u;
		inp.close();
	});
}
const datefmt = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/;
const status_filter = /^https?:\/{2}\/*(www\.)?twitter\.+com\/+[A-Z][A-Z0-9_]+\/+status\/+(?<status>\d+)(?!\/+(photo|video))(\/*|\?.*)$/i;
// (\/+(likes|retweets(\/+with_comments)?))?
const props = {
	fields: ["original","mimetype","statuscode","timestamp","endtimestamp","groupcount","uniqcount"],
	types: [,,'int','date','date','int','int']
}
const host = "https://web.archive.org/";
const ns = host+"web/";
// also scrape main page
var overload = 100000;
do
{
	// read indivdual pages of wildcard search if even necessary
	var entrylist = null;
	try {
		var req = await fetch(ns+"timemap/json"+"?"+q({
			url: "https://twitter.com/"+user_target+"/status/",
			matchType: "prefix",
			collapse: "urlkey",
			output: "json",
			fl: props.fields.toString(),
			filter: "!statuscode:[45]..", // regex :thonk:
			limit: overload
		}));
		entrylist = await req.json();
	} catch {
		if ((overload >>= 2) < 1)
		{
			error("Failed to load");
			break;
		}
		continue;
	}
	assert(entrylist, "Entry list not valid.");
	if (entrylist.length < 1)
	{
		error("No URLs found under user "+user_target+".");
		break;
	}
	entrylist = entrylist.slice(1).map(e => {
		if (i === 0) return null;
		var obj = {};
		for (var i = 0; i < props.fields.length; i++)
		{
			var field = props.fields[i];
			if (field === "mimetype")
			{
				if (["text/html","application/json","unk"].indexOf(e[i]) < 0)
					return e;
			}
			var value = e[i];
			switch (props.types[i])
			{
				case 'int':
					value = (value === '-') ? null : parseInt(value);
					break;
				case 'date':
					value = new Date(...datefmt.exec(value).slice(1));
					break;
			}
			obj[field] = value;
		}
		return obj;
	}).filter(e => e !== null && status_filter.exec(e.original) !== null);
	
	for (var i = 0; i < entrylist.length; i++)
	{
		var cc = entrylist[i].uniqcount;
		
		var req = (await fetch(ns+"0if_/"+entrylist[i].original, {verbose: true}));
		var ct =
			req.headers.get("x-archive-orig-last-modified") ??
			req.headers.get("x-archive-orig-date") ??
			req.headers.get("memento-datetime");
		var type = mime.getExtension(req.headers.get('content-type'));
		var id = BigInt(status_filter.exec(entrylist[i].original).groups.status);
		var status = null;
		
		log(id.toString(36) + ' ' + type);
		switch (type)
		{
			case 'html':
				//log(status);
				//log(parseFromString(await req.text()));
				break;
			case 'json':
				var res = await req.json();
				// skip if not actually by this user because
				// somehow it redirects to others' tweets
				// and id doesn't match
				if (res.hasOwnProperty('data')) // wtf is this https://web.archive.org/web/20221210111551/https://twitter.com/ptr__WESLEY/status/1601536165697310720
				{
					res = res.data;
					res.id_str = res.id ?? null;
					res.in_reply_to_status_id_str = null;
					var rr = 'referenced_tweets';
					if (res.hasOwnProperty(rr))
					{
						for (var k = 0; k < res[rr].length; k++)
							if (res[rr][k].type === 'replied_to')
								res.in_reply_to_status_id_str = res[rr][k].id;
					}
					res = {
						...res,
						...(res.public_metrics ?? {})
					}
				}
				log(res);
				status = {
					id: BigInt(res.id_str),
					//date: new Date(res.created_at),
					date: new Date(parseInt(res.timestamp_ms)),
					text: res.text,
					src: res.source,
					trunc: res.truncated,
					replyto:
						res.in_reply_to_status_id_str === null ?
							null : BigInt(res.in_reply_to_status_id_str),
					stats: {
						likes: res.favorite_count,
						rts: res.retweet_count,
						quotes: res.quote_count,
						replies: res.reply_count
					},
					quote: res.is_quote_status ?? null,
					geo: res.geo ?? null,
					coords: res.coordinates ?? null,
					place: res.place ?? null,
					captime: new Date(ct)
				};
				//log(status);
				break;
			default:
				error("unknown type from status "+id+": "+type);
				break;
		}
		
		if (false)
		{
			var captures;
			try {
				var req = await fetch(host+"__wb/sparkline"+"?"+q({
					output: "json",
					collection: "web",
					url: entrylist[i].original
				}));
				captures = await req.json();
			} catch {
				overload >>= 2;
				if (overload < 1)
				{
					error("Failed to load");
					break;
				}
				continue;
			}
		}
		
		for (var j = 0; j < 100; j++)
		{
		}
	}
	
	break;
}
while (true);
log('done (nope)');


// wildcard search under /status/
// https://web.archive.org/web/timemap/json?url=https://twitter.com/ABCDEFGH/status/16&matchType=prefix&collapse=urlkey&output=json&fl=original,mimetype,timestamp,endtimestamp,groupcount,uniqcount&filter=!statuscode:[45]..&limit=100000
// search captures just for the sake of making sure the data is saved properly
// https://web.archive.org/__wb/sparkline?output=json&url=https%3A%2F%2Ftwitter.com%2FABCDEFGH%2Fstatus%2F12345&collection=web


