
import {readFileSync, writeFileSync, mkdirSync} from 'fs';
import {compress, decompress, CHECK_SHA256} from 'lzma-native';
import {extname, basename, dirname} from 'path';
import {deserialize, serialize} from 'bun:jsc';
import {sleep, sleepSync} from 'bun';
import {inspect} from 'util';
import mime from 'mime/lite';
import rl from 'readline-sync';
import {parseFromString} from 'dom-parser';
import {'stringify' as q} from 'querystring';
'use strict';

const [log, error] = [console.log, console.error];
const channel = process.stdout, input = process.stdin;
const w = (...a) => channel.write(...a);
log("Loading");

import {$} from 'bun';
//log((await $`clear`.text())); // default clear func from --watch/--hot doesn't scroll back to the top
const assert = (o,m="Object not valid.") => {
	if (typeof o === 'undefined' || o === undefined || o === null || o === false)
		throw m;
};

//																			 64								   96
//																			 |								   |
const bc = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz !"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';
//const bc = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz  !"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿ';
BigInt.prototype.toJSON = function() {
	var _ = '', val = this, rdx = BigInt(bc.length);
	do {
		_ = bc[parseInt(val % rdx)] + _;
	} while (val >= rdx, val /= rdx);
	return 'n' + _;
};
const common_props = [
	// filter status objects with these keys to find uncaught
	// properties in other tweets or that i have yet to support
	// and would be necessary to include in saved files;
	// also automatically don't include properties which have no data or are null
	"id", "id_str", "author_id",
	"date", "text", "source", "truncated",
	"timestamp_ms", // appears invariably
	"in_reply_to_status_id", "in_reply_to_status_id_str",
	"in_reply_to_user_id", "in_reply_to_user_id_str",
	"in_reply_to_screen_name",
	//"contributors", // what's this, constantly = null
	"filter_level", // what's this, constantly says "low"
	"favorite_count", "retweet_count", "like_count", "quote_count", "reply_count", "bookmark_count", "impression_count",
	"is_quote_status",
	"geo", "coordinates", "place",
	"reply_settings",
	"possibly_sensitive",
	"edit_history_tweet_ids", "edit_controls",
	"conversation_id", // thing it's replying to or the tweet itself if not a reply?
	"created_at",
	"lang",
	"public_metrics",
	"user", // TODO: STORE SOMEWHERE, OBVIOUSLY NOT IN EVERY SINGLE TWEET, and maybe track changes to bio, etc
	"retweeted_status", // if not own user's tweet, change this to just an id maybe?
	"favorited", "retweeted",
	"entities", // hashtags, urls, user_mentions, symbols
	//"attachments", // keeps showing as blank
	//"referenced_tweets",
	//"article", // empty...
	//"context_annotations", // ??, looks like entities.topics
	
	//referenced_tweets: [ { type: 'quoted', id: '1789230252218011788' } ]
	//referenced_tweets: [ { type: 'replied_to', id: '1789773593053733304' } ]
];
//const probably_missing = ["source", "truncate"];
// some totally good users to test (maybe actually because of varying data, but also, LOTS OF DOWNLOADING!):
// 322ahsiws, ptr__WESLEY
const user_filter = /^\s*@?([A-Z0-9_]+)\s*$/i;
const use_param = process.argv.length > 2;
var gc_interval = 0;
var user_target = null;
var test = {}; // collection test
do {
	user_target = (use_param ? process.argv[2] : rl.question("Enter username: ")).trim(); // WAIT WHY DOES THIS USE POWERSHELL // GTF-OFF THIS
	if (user_target === 'i' || user_target === '' || !user_filter.test(user_target))
	{
		error("Invalid username, retry.");
		if (use_param)
			process.exit(1);
	}
	else
		break;
} while (true);
// you may be old but are you this old https://web.archive.org/web/*/https://twitter.com/%23!*
log("Processing "+user_target);
if (user_target.startsWith('@'))
	user_target = user_target.substr(1);
const datefmt = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/;
const status_filter = /^https?:\/{2}\/*(www\.)?twitter\.+com\/+(%23!)?[A-Z0-9_]+\/+status\/+(?<status>\d+)(?!\/+(photo|video))(\/*|\?.*)$/i;
// (\/+(likes|retweets(\/+with_comments)?))?
const props = {
	fields: ["original","mimetype","statuscode","timestamp","endtimestamp","groupcount","uniqcount"],
	types: [,,'int','date','date','int','int']
};
const host = "https://web.archive.org/";
const ns = host+"web/";
// also scrape main page
const overload_default = 100000;
var overload = overload_default;
do {
	// read indivdual pages of wildcard search if even necessary
	var entrylist = null;
	// TODO: do-while narrow down first digits to paginate status list that exceeds overload
	log("Loading "+user_target+"/status/*");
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
	log("Sorting...");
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
	}).filter(e => e !== null && status_filter.test(e.original)).sort((a,b)=>a.timestamp-b.timestamp);
	
	for (var i = 0; i < entrylist.length; i++)
	{
		var cc = entrylist[i].uniqcount;
		var cap = ns+"0if_/"+entrylist[i].original;
		var req = (await fetch(cap));
		var ct =
			req.headers.get("x-archive-orig-last-modified") ??
			req.headers.get("x-archive-orig-date") ??
			req.headers.get("memento-datetime");
		var type = mime.getExtension(req.headers.get('content-type'));
		var id = BigInt(status_filter.exec(entrylist[i].original).groups.status);
		// 2024-01-01T00:00:00.000Z
		var status = null;
		
		//log(id.toString(36) + ' ' + type);
		switch (type)
		{
			case 'htm': // who uses this (idiots)
			case 'html':
				//log(status);
				w("\ngot html: "+entrylist[i].original);
				//log(parseFromString(await req.text()));
				break;
			case 'json':
				var res = await req.json();
				var op = null;
				w('\r'+' '.repeat(28)+"Status: "+id+" ("+id.toJSON()+")\r");
				// skip if not actually by this user because
				// somehow it redirects to others' tweets,
				// and if id doesn't match
				var extradata = null;
				if (res.hasOwnProperty('data')) // wtf is this https://web.archive.org/web/20221210111551/https://twitter.com/ptr__WESLEY/status/1601536165697310720
				{
					res = res.data;
					op = res.author_id ?? null;
					res.id_str = res.id ?? null;
					res.in_reply_to_status_id_str = null;
					var rr = 'referenced_tweets';
					if (res.hasOwnProperty(rr))
					{
						// get tweets that match the current user id
						for (var k = 0; k < res[rr].length; k++)
							if (res[rr][k].type === 'replied_to')
								res.in_reply_to_status_id_str = res[rr][k].id;
					}
					res = {
						...res,
						...(res.public_metrics ?? {})
					};
					delete res.public_metrics;
					extradata = res.includes;
				}
				//else
					//log(inspect(res, 100, null, true));
				// catch
				//log(res);
				status = {
					id: BigInt(res.id_str),
					//date: new Date(res.created_at),
					date: new Date(res.timestamp_ms === undefined ? res.created_at : parseInt(res.timestamp_ms)),
					text: res.text,
					src: res.source,
					trunc: res.truncated,
					capture: req.url,
					replyto:
						res.in_reply_to_status_id_str === null ?
							null : BigInt(res.in_reply_to_status_id_str),
					stats: {
						likes: res.favorite_count ?? res.like_count,
						rts: res.retweet_count,
						quotes: res.quote_count,
						replies: res.reply_count,
						bmarks: res.bookmark_count ?? 0,
						views: res.impression_count ?? null
					},
					quote: res.is_quote_status ?? null,
					geo: res.geo ?? null,
					coords: res.coordinates ?? null,
					place: res.place ?? null,
					captime: new Date(ct),
					canreply: res.reply_settings ?? null,
					maybesens: res.possibly_sensitive ?? null,
					edits: (res.edit_history_tweet_ids ?? [null]).slice(1) // guessing goes from oldest to newest
				};
				const excludeable = {
					null: (p) => !(p instanceof Date) && (
						(p === null) || (typeof p === 'object' && Object.keys(p).length < 1) ||
						(Array.isArray(p) && p.length < 1)
					),
					stats: (p) => {
						for (var i in p)
							if (p[i] < 1)
								delete p[i];
						return Object.keys(p).length < 1;
					},
					canreply: (p) => p === 'everyone',
					maybesens: (p) => !p
				};
				Object.keys(status).forEach(i => {
					if ((excludeable[i] ?? excludeable[null])(status[i],status,i))
						delete status[i];
				});
				//log(res);
				//w(res.timestamp_ms+"\r");
				w(status.date.toISOString()+"\r");
				if (res.hasOwnProperty("extended_tweet"))
					status.text = res.extended_tweet.full_text;
				var missed_something = false;
				var important = (o => { // maybe not
					var i = {};
					Object.keys(o)
						.filter(e => common_props.indexOf(e) === -1 &&
							!(o[e] === null || o[e] === undefined || !Object.hasOwn(o[e])))
						.forEach(e => (missed_something = true, i[e] = o[e]));
					return i;
				})(res);
				if (missed_something)
				{
					log("\n\x1b[91mMissed properties:\x1b[0m");
					log(inspect(important, 100, null, true));
				}
				if (gc_interval++ >= 50)
				{
					//log('\n'+inspect(test, 100, null, true));
					gc_interval = 0;
					Bun.gc(true); // seriously thinking GC in javascript actually works...
				}
				//log(status);
				test[id.toJSON()] = status;
				break;
			default:
				error("unknown type from status "+id+": "+type);
				break;
		}
		
		if (false)
		{
			// https://web.archive.org/__wb/sparkline?output=json&url=https%3A%2F%2Ftwitter.com%2Fptr__WESLEY%2Fstatus%2F1520138659554603008&collection=web
			var captures;
			try {
				var req = await fetch(host+"__wb/sparkline"+"?"+q({ // 404 directly but not on timeline view HOW
					output: "json",
					collection: "web",
					url: entrylist[i].original
				}));
				captures = await req.json();
				console.log(captures);
			} catch {
				error("Failed to load timeline list");
			}
		}
		
		//for (var j = 0; j < 100; j++)
		{
		}
	}
	
	overload = overload_default;
	break;
} while (true);

//log(test);
//writeFileSync("test.xz", await compress(Buffer(64), {check:lzma.CHECK_SHA256, preset:9, synchronous:true, dict_size: 1024*1024*128, blockSize:1024*1024*64}));
writeFileSync(user_target+"_statuses.json.xz",
	await compress((true ? JSON.stringify : serialize)(test, null, '\t'), { // bigger in compression with serialize, HOW
		preset:9, synchronous:true, check:CHECK_SHA256, // why
		dict_size: 1024*1024*128, blockSize:1024*1024*64
	})
);
//log(deserialize(serialize(test)));

log('\ndone (nope)');
//process.exit(0);

// wildcard search under /status/
// https://web.archive.org/web/timemap/json?url=https://twitter.com/ABCDEFGH/status/16&matchType=prefix&collapse=urlkey&output=json&fl=original,mimetype,timestamp,endtimestamp,groupcount,uniqcount&filter=!statuscode:[45]..&limit=100000
// search captures just for the sake of making sure the data is saved properly
// https://web.archive.org/__wb/sparkline?output=json&url=https%3A%2F%2Ftwitter.com%2FABCDEFGH%2Fstatus%2F12345&collection=web


