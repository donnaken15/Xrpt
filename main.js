
'use strict';

import {readFileSync, writeFileSync, mkdirSync} from 'fs';
import {compress, decompress, CHECK_SHA256} from 'lzma-native';
import {extname, basename, dirname} from 'path';
//import {deserialize, serialize} from 'bun:jsc';
import {sleep, sleepSync} from 'bun'; // $
import {'stringify' as q} from 'querystring';
import {inspect} from 'util';
import {parse} from 'node-html-parser'; // one export lol, but 20 dependencies :(
import mime from 'mime/lite';
import rl from 'readline-sync';

const [log, error] = [console.log, console.error];
const channel = process.stdout, input = process.stdin;
const w = (...a) => channel.write(...a);
log("Loading");

const assert = (o,m="Object not valid.") => { // when integrating flow, use import instead
	if (typeof o === 'undefined' || o === undefined || o === null || o === false)
		throw m;
};
// import {UI, assert, canDraw} from 'flow';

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
	"date", "text", "source", "truncated", // what is this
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
const format = (str, ...params) => str.replace(/(((?!%%)(.)|^)%)([1-9][0-9]*)/g,(...cap)=>cap[2]+params[parseInt(cap[4]-1)]); // couldn't get %0 working, unless i messed something up >:(
// want to do a selection builder just for the sake of pretty structuring or something
const capture_url = /^https?:\/{2,3}web\.archive\.org\/web\/([0-9]{4})([0-9]{2})([0-9]{2})([0-9]{2})([0-9]{2})([0-9]{2})((i[mf]|oe)_)?\/(https?:\/\/.+)/;
const selector_bases = {
	bs4_tweet: 'div.tweet.permalink-tweet',
	bs4_stats: 'div.tweet-stats-container>ul.stats>li.js-stat-%1>a', // lol
	canon_url: ['html','head'].map(s=>s+'>link[rel="canonical"]').join(','),
	starts_breaking: 'div[itemprop="hasPart"]',
	match_id: 'meta[itemprop="identifier"][content="%i"]', // HACKY AND STUPID!!!!!
	statz_2022: (p) => ({
		select: [selector_bases.starts_breaking, 'div[itemprop="interactionStatistic"]', 'meta[itemprop="name"][content="'+p+'"]'],
		has: selector_bases.match_id,
		value: o=>parseInt(o.parentNode.querySelector('meta[itemprop="userInteractionCount"]').getAttribute('content')),
		test: "----------!-!-!-!-!-!-!-!-!-!-!-!-----------------------------" // marker for my poor eyes
	})
};
const node_props = [
	"textContent",
	"innerHTML"
];
const quoted = /^["“].+["”]$/;
function dequote(text)
{
	if (quoted.test(text))
	{
		log('quoted')
		text = text.slice(1,-1);
	}
	return text;
}
const property_scanners = {
	// covering captures pre-client-side-javascript-destruction
	text: {
		important: true,
		tree: [
			{ // from top to down, most expected and rawest form of property to most unusual if upper forms are missing
				select: [selector_bases.bs4_tweet, "p.tweet-text"],
				value: "textContent" // get from attribute or text in node
				// ^ string as key or call function on object (o)=>(o.getAttribute(...))
				// if failed to find, don't store it :(
			},
			{
				select: [selector_bases.starts_breaking, 'div[data-testid="tweetText"]>span'],
				has: selector_bases.match_id, // HACKY AND STUPID!!!!!
				value: "textContent"
			},
			{
				select: 'meta[property="og:description"]', // why: “”
				value: o=>dequote(o.getAttribute('content'))
			},
		]
	},
	op: {
		tree: [
			{
				select: selector_bases.bs4_tweet,
				value: o=>o.getAttribute('data-screen-name')
			},
		]
	},
	id: {
		tree: [
			{
				select: selector_bases.bs4_tweet,
				value: o=>o.getAttribute('data-tweet-id')
			},
			{
				select: [selector_bases.starts_breaking, 'meta[itemprop="identifier"]'],
				has: selector_bases.match_id,
				value: o=>BigInt(o.getAttribute('content'))
			},
		]
	},
	date: {
		important: true,
		tree: [
			{
				select: [selector_bases.bs4_tweet, "._timestamp"].join(' '),
				value: o=>new Date(parseInt(o.getAttribute('data-time-ms')))
			},
			{
				select: [selector_bases.starts_breaking, 'meta[itemprop="datePublished"]'],
				has: selector_bases.match_id,
				value: o=>new Date(o.getAttribute('content'))
			},
		]
	},
	"stats.likes": {
		tree: [
			{
				select: format(selector_bases.bs4_stats, "favorites"),
				value: o=>parseInt(o.getAttribute('data-tweet-stat-count'))
				// ^ to reduce this, make list of keys to detect if wanted value is a property or an attribute
			},
			statz_2022('Likes'),
		]
	},
	"stats.rts": {
		tree: [
			{
				select: format(selector_bases.bs4_stats, "retweets"),
				value: o=>parseInt(o.getAttribute('data-tweet-stat-count'))
			},
			statz_2022('Retweets'),
		]
	},
	"stats.qrts": {
		tree: [
			statz_2022('Quotes'),
		]
	},
	"stats.replies": {
		tree: [
			{
				select: [selector_bases.bs4_tweet, 'div.ProfileTweet-action--reply span.ProfileTweet-actionCountForPresentation'].join(' '),
				value: o=>(isNaN(parseInt(o.text.trim()))?0:parseInt(o.text.trim()))
			},
			{
				select: [selector_bases.starts_breaking, 'meta[itemprop="commentCount"]'],
				has: selector_bases.match_id,
				value: o=>parseInt(o.getAttribute('content'))
			},
			statz_2022('Replies'),
		]
	},
	// capturing image URLs from HTML will probably be a half nightmare at this rate
	replyto: {
		tree: [
			{
				select: selector_bases.bs4_tweet,
				value: o=>BigInt(o.getAttribute('data-conversation-id'))
			},
		]
	},
	captime: {
		tree: [
			{ // need to get this some way and not have to rely on the toolbar code
				select: selector_bases.canon_url,
				value: o=>{
					var link = o.getAttribute('href'), caps = capture_url.exec(link);
					if (caps === null)
						return null;
					return new Date(format("%1-%2-%3T%4:%5:%6.000Z", ...caps.slice(1,7)));
				}
			},
		]
	},
	capture: {
		important: true,
		tree: [
			// i've locked myself into this....,
			// but also to have it stored inside the capture helps decentralized page downloads
			// have a concrete record of the source... UNLESS IT'S PAST 2022!!
			// (text can't be grabbed at that point anyway, screw javascript, as i write in javascript)
			{
				select: selector_bases.canon_url,
				value: o=>o.getAttribute('href')
			},
		]
	},
}
var LOG_SCANNERS = Bun.env.LOG_SCANNERS==='1';
function scrape(doc, scanner, id, bail_if_missing=[])
{
	var builder = {};
	var scanners = {};
	var no_hope = false;
	for (var key in scanner)
	{
		var q = scanner[key], sel = null, acc = null, found = false, worked = null;
		for (var i = 0; i < q.tree.length; i++)
		{
			var qs = q.tree[i].select;
			//log(qs);
			if (Array.isArray(qs))
				qs = qs.join(' ');
			sel = doc.querySelector(qs.replaceAll('%i',id.toString()));
			//log(sel);
			if (!sel)
				continue;
			//log(sel.rawAttrs);
			// HACKY AND STUPID!!!!!
			if (q.tree[i].hasOwnProperty('has')) // how fitting
			{
				qs = q.tree[i].select;
				var top = doc.querySelectorAll(
					Array.isArray(qs)?
					qs[0].replaceAll('%i',id.toString()):
					qs.replaceAll('%i',id.toString())
				);
				var hasnt = true;
				for (var j = 0; j < top.length; j++)
					if (top[j].querySelector(q.tree[i].has.replaceAll('%i',id.toString())) !== null)
					{
						hasnt = false;
						sel = top[j];
						//log(sel.innerHTML.substring(0,9440));
						//log(id);
						//log(qs.slice(1).map(s=>s.replaceAll('%i',id.toString())).join(' '));
						//log(q.tree[i]);
						if (Array.isArray(qs))
							sel = sel.querySelector(qs.slice(1).map(s=>s.replaceAll('%i',id.toString())).join(' '));
						break;
					}
				if (hasnt || sel === null)
					continue;
				// this was infuriating me, but i realized, there was no text (2nd tweet):
				// https://web.archive.org/web/20220705055201/https://twitter.com/ptr__WESLEY/status/1544197289941557248
				// so i guess it makes sense.....
			}
			//log();
			found = true;
			acc = q.tree[i].value;
			worked = i;
			break;
		}
		var desc = builder;
		if (!found && bail_if_missing.includes(key))
		{
			no_hope = true;
		}
		if (!q.important && !found)
			continue;
		key.split('.').forEach((k,x,c)=>{
			if (x<c.length-1)
			{
				if (!desc.hasOwnProperty(k))
					desc[k] = {};
				desc = desc[k];
			}
			else
			{
				var content = (!found ? ("MISSING") : (typeof acc === 'function' ? acc(sel) : sel[acc]));
				if (found && LOG_SCANNERS)
					scanners[key] = worked; // log which selector worked first
				if (typeof content === 'string')
					content = content.trim();
				desc[k] = content;
			}
		});
	}
	if (LOG_SCANNERS)
	{
		for (var i in scanners) // die a-gnostics
		{
			var test = scanner[i].tree;
			scanners[i] = {
				worked_index: scanners[i],
				worked: test[scanners[i]].select,
				last: test.length-1
			};
		}
		builder._scanners = scanners;
	}
	if (no_hope)
		return null;
	return builder;
}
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
function cleanup(o) // get rid of null values
{
	Object.keys(o).forEach(i => {
		if ((excludeable[i] ?? excludeable[null])(o[i],o,i))
			delete o[i];
	});
}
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
function concat_regex(...rs) // maybe make general toolbox style package with these specific funcs
{
	var flags = '';
	var src = '';
	rs.forEach((r,i)=>{
		flags += r.flags;
		var s = r.source;
		if (s.startsWith('^') && i > 0)
				s = s.slice(1);
		if (s.endsWith('$') && i < rs.length-1)
			s = s.slice(-1);
		src += s;
	});
	// too lazy to figure out the flags part myself https://stackoverflow.com/questions/185510
	return new RegExp(src, flags.split("").sort().join("").replace(/(.)(?=.*\1)/g, ""));
}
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
	log("Number of items got: "+(overload>=entrylist.length?'>=':'')+entrylist.length);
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
		var	cc = entrylist[i].uniqcount, req,
			cap = ns+"0if_/"+entrylist[i].original, ct =
			req.headers.get("x-archive-orig-last-modified") ??
			req.headers.get("x-archive-orig-date") ??
			req.headers.get("memento-datetime");
		try {
			req = await fetch(cap);
		} catch(why) {
			error('Failed request (status '+id+')');
			error(why);
			continue;
		}
		var type = mime.getExtension(req.headers.get('content-type'));
		var id = BigInt(status_filter.exec(entrylist[i].original).groups.status);
		// 2024-01-01T00:00:00.000Z
		var status = null;
		
		if (!req.ok)
		{
			error('Failed request (status '+id+'): '+req.status+' '+req.statusText+'');
			continue;
		}
		// in a case of scraping multiple accounts,
		// if got two handles of the same account,
		// should probably merge into one array
		
		//log(id.toString(36) + ' ' + type);
		w('\r'+' '.repeat(50)+"Status: "+id+" ("+id.toJSON()+")\r");
		switch (type)
		{
			case 'htm': // who uses this spelling (idiots)
			case 'html':
				//log(status);
				//w("\ngot html: "+entrylist[i].original);
				if (Bun.env.LOG_HTML_RES==='1')
					log(req);
				// hmm https://bun.sh/docs/runtime/env#configuring-bun
				var	doc = parse(await req.text()), status = scrape(doc, property_scanners, id, ['text']);
				if (status === null)
				{
					error("Could not get necessary information (status "+id+")");
					continue;
				}
				if (status.hasOwnProperty("op") && status.op.toLowerCase() !== user_target.toLowerCase())
				{
					error("Username mismatch: "+status.op+" =/= "+user_target);
					break;
				}
				delete status.op;
				break;
			case 'json':
				var res = await req.json();
				var op = null;
				// skip if not actually by this user because
				// somehow it redirects to others' tweets,
				// and if id doesn't match
				// same with HTML......
				// or if it's because they retweeted it..?
				// seeing names that were mutual to an account sometimes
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
				extradata = extradata ?? {};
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
					lang: res.lang ?? null,
					captime: new Date(ct),
					canreply: res.reply_settings ?? null,
					maybesens: res.possibly_sensitive ?? null,
					edits: (res.edit_history_tweet_ids ?? [null]).slice(1) // guessing goes from oldest to newest
				};
				//log(res);
				//w(res.timestamp_ms+"\r");
				if (res.hasOwnProperty("extended_tweet"))
					status.text = res.extended_tweet.full_text;
				//if (res.hasOwnProperty("includes")) // uhhh
				{
					if (extradata.hasOwnProperty("media"))
					{
						if (!status.hasOwnProperty("media"))
							status.media = [];
						status.media.push(extradata.media);
					}
				}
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
				break;
			default:
				error("unknown type from status "+id+": "+type);
				continue;
		}
		cleanup(status);
		w(type.padEnd(4)+' '+status.date.toISOString()+"\r");
		status.format = type;
		test[id.toJSON()] = status;
		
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
				log(captures);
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
writeFileSync(user_target+"_statuses.json", JSON.stringify(test));

// stupid thing is cutting off
/*writeFileSync(user_target+"_statuses.json.xz",
	await compress((true ? JSON.stringify : serialize)(test, null, '\t'), { // bigger in compression with serialize, HOW
		preset:9, synchronous:true, check:CHECK_SHA256, // why
		dict_size: 1024*1024*128, blockSize:1024*1024*64
	})
);*/

log('\ndone (nope)');
//process.exit(0);

// wildcard search under /status/
// https://web.archive.org/web/timemap/json?url=https://twitter.com/ABCDEFGH/status/16&matchType=prefix&collapse=urlkey&output=json&fl=original,mimetype,timestamp,endtimestamp,groupcount,uniqcount&filter=!statuscode:[45]..&limit=100000
// search captures just for the sake of making sure the data is saved properly
// https://web.archive.org/__wb/sparkline?output=json&url=https%3A%2F%2Ftwitter.com%2FABCDEFGH%2Fstatus%2F12345&collection=web


