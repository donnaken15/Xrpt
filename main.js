'use strict';

import {readFileSync, writeFileSync, mkdirSync} from 'fs';
import {extname, basename, dirname} from 'path';
import {sleep, sleepSync} from 'bun'; // $
import {'stringify' as q} from 'querystring';
import {parse} from 'node-html-parser'; // one export lol, but 20 dependencies :(
import {'escape' as esc, 'unescape' as unesc} from 'he';
import {getExtension} from 'mime-lite';
import {inspect} from 'util';
import {diff, detailedDiff} from 'deep-object-diff';
import {'createInterface' as cRL} from 'readline';

const [log, error] = [console.log, console.error];
const [channel, input] = [process.stdout, process.stdin];
const w = (...a) => channel.write(...a);
const user_filter = /^\s*@?([A-Z0-9_]+)\s*$/i;
const use_param = process.argv.length > 2;
var user_target = null;
var rl = q=>(new Promise(r=>{ // THIS IS ALL YOU NEED TO DO!!!!!!!!!!!!!!!!!!
	var il = cRL({input: input, output: channel, terminal: false});
	il.question(q,i=>{il.close();r(i);});
}));
// CAN'T DO Object.prototype.Has = hasOwnProperty AS IT BREAKS THE HTML PARSER
do {
	user_target = (use_param ? process.argv[2] : await rl("Enter username: ")).trim();
	if (user_target === 'i' || user_target === '' || !user_filter.test(user_target))
	{
		error("Invalid username, retry.");
		if (use_param)
			process.exit(1);
	}
	else
		break;
} while (true);
log("Loading");
console.time("defines");
// import {UI, assert, canDraw} from 'flow';
function map(c=(v,k,o)=>v,_this) {
	if (typeof _this === 'undefined')
		_this = this;
	var _new = {..._this};
	Object.keys(_new).forEach(k=>_new[k]=c(_new[k],k,_new));
	return _new;
}
const placebo = p => p;
const format = (str, ...params) => String(str).replace(/(((?!%%)(.)|^)%)([1-9][0-9]*)/g,(...cap)=>cap[2]+params[parseInt(cap[4]-1)]);
const stktrc = () => new Error().stack.replace(/.+\n/mi,'').replace(/^\s+at\s+/gmi,'');
// couldn't get %0 working, unless i messed something up >:(
var loading = (Promise.all([
	(async()=>{
		BigInt.prototype.JSON_MARKER = 'n';
		Date.prototype.JSON_MARKER = 'd';
		//																			64								 96
		//																			|								 |
		const bc = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz !"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~\x7F'; // 
		//const bc = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz  !"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿ';
		function tinyint(v,m='n') // how oxymoronic
		{
			if (typeof v === 'number')
				if (isNaN(v))
					return "FIXME<"+String(m)+">:"+String(v)+"###\n"+stktrc();
			var _ = '', val = BigInt(v), rdx = BigInt(bc.length);
			do { _ = bc[parseInt(val % rdx)] + _; } while (val >= rdx, val /= rdx);
			return '\x01' + m + _; // stupid JSON has to store it as \u0001n // 
			// and i don't want to have to intrude on actual usage of other characters
		}
		function expandint(i,c=BigInt)
		{
			var x = i.split(''), y = 0, z = BigInt(0);
			while (x.length > 0)
			{
				z += BigInt(bc.indexOf(x.pop()))*(BigInt(bc.length)**BigInt(y));
				y++;
			}
			return c(z);
		}
		const date_rgx = /^(?<Y>\d{4})\-(?<M>\d{2})-(?<D>\d{2})T(?<h>\d{2}):(?<m>\d{2}):(?<s>\d{2}\.\d{2})Z$/;
		Date.prototype.toString = Date.prototype.toLocaleString;
		Date.prototype.toJSON = function() { return tinyint(this.getTime(),this.JSON_MARKER); };
		BigInt.prototype.toJSON = function() { return tinyint(this,this.JSON_MARKER); };
		String.prototype.insert = function(pos,text,erase=0) { // make compatible with array? for whatever reason, because im crazy
			assert(!isNaN(pos)&&!isNaN(erase)&&erase>=0,"invalid arguments: "+inspect({pos,text,erase},0,null,true));
			return [ this.slice(0,Number(pos)), text, this.slice(pos+erase) ].join('');
		};
		Object.defineProperty(Array.prototype, 'decimate', {
			value: (String.prototype.decimate = function(...idxs) {
				var i = 0, why = idxs.filter((x,y,a)=>y===a.indexOf(x)).sort((a,b)=>a-b).map(e=>this.slice(i,i=e));
				why.push(this.slice(i));
				return why.filter(s=>s.length>0);
			})
		});
		return {
			assert: (o,m="Object not valid.") => { // when integrating flow, use import instead
				if (typeof o === 'undefined' || o === undefined || o === null || o === false)
					throw m;
			},
			dequote: function(text) {
				if (/^["“].+["”]$/.test(text))
				{
					//log('quoted');
					text = text.slice(1,-1);
				}
				return text;
			},
			/**
			*	@param {Date} d8
			*	@returns Wayback machine snapshot timestamp
			*/
			wbts: (d8) => [
				1900+d8.getYear(), d8.getMonth()+1, ...(['Date','Hours','Minutes','Seconds'].map(s=>d8['get'+s]()))
			].map(s=>s.toString().padStart(2,'0')).join(''),
			dump: j => JSON.stringify(j,null,'\t').replace(/([^\\])\\u0001/g, '$1\u0001'),
			restore: s => JSON.parse(s.replaceAll('\x01','\\u0001'),
				(k,v,c) => ((typeof v==='string' && v.startsWith('\x01')) ?
					expandint(v.substring(2),{ d: v=>new Date(parseInt(v)), n: BigInt }[v[1]]) :
					((date_rgx.test(v) && (['date','captime','joined'].includes(k))) ? new Date(v) : v)))
		};
	})(),
	(async()=>({
		common_props: [
			// filter status objects with these keys to find uncaught
			// properties in other tweets or that i have yet to support
			// and would be necessary to include in saved files;
			// also automatically don't include properties which have no data or are null
			"id", "id_str", "author_id", "date", "text", "source",
			"truncated", // what is this
			"timestamp_ms", // appears invariably
			"in_reply_to_status_id", "in_reply_to_status_id_str",
			"in_reply_to_user_id", "in_reply_to_user_id_str", "in_reply_to_screen_name",
			//"contributors", // what's this, constantly = null
			"filter_level", // what's this, constantly says "low"
			"favorite_count", "retweet_count", "like_count", "quote_count",
			"reply_count", "bookmark_count", "impression_count",
			"is_quote_status", "reply_settings", "geo", "coordinates", "place",
			"possibly_sensitive", "edit_history_tweet_ids", "edit_controls",
			"conversation_id", // thing it's replying to or the tweet itself if not a reply?
			"created_at", "lang", "public_metrics",
			"favorited", "retweeted", "retweeted_status", // if not own user's tweet, change this to just an id maybe?
			//"entities", // hashtags, urls, user_mentions, symbols
			//"attachments", // keeps showing as blank
			//"referenced_tweets",
			//"article", // empty...
			//"context_annotations", // ??, looks like entities.topics
			
			//referenced_tweets: [ { type: 'quoted', id: '1789230252218011788' } ]
			//referenced_tweets: [ { type: 'replied_to', id: '1789773593053733304' } ]
		], bio_props: [
			'description', 'name', 'verified', 'url', 'geo_enabled', 'location', 'pinned_tweet_id'
		], ustats_props: [
			'followers_count', 'following_count',
			'listed_count', 'friends_count', // lol
			'like_count', 'favourites_count', // "FAVOURITE" EWWWWWWW!!!!!!!!! EWWWWWWWWWWWWWWWWWWWWWW!!!!!!!!!
			'tweet_count', 'statuses_count',
		], bio_mergers: [
			(o,p)=>[o.captime,o[p]],
			(o,n,p)=>{
				var item = o[p];
				if (Array.isArray(item))
					item = item.slice(-1)[0][1];
				return item !== n[p];
			}
		], entity_procs: {
			urls: (o,status)=>o.filter((e,i,a)=>{
				return i === a.findIndex(o=>(e.start===o.start&&e.end===o.end&&e.url===o.url)); // WHY
			}).toReversed().forEach(url=>{
				var start, end;
				[start, end] = (url.hasOwnProperty("start")) ? [url.start, url.end] : url.indices;
				//end += 'https://web.archive.org/web/00000000000000/'.length; // WHY
				end += url.url.length - (end - start); // WHY
				try {
					status.text = status.text.insert(start, common_regex.original_url.exec(url.expanded_url).groups.target, end-start);
				} catch {
					log(status, url);
				}
			}),
			user_mentions: (o,status)=>{
				var mentions = (status.mentions = []);
				o.forEach(user=>{
					mentions.push({
						id: BigInt(user.id_str),
						name: user.name,
						handle: user.screen_name
					});
				});
			}
		}
	}))(),
	(async()=>{
		const excludeable = {
			null: p => !(p instanceof Date) && (
				(p === null) || (typeof p === 'object' && Object.keys(p).length < 1) ||
				(Array.isArray(p) && p.length < 1)
			),
			stats: (p) => {
				for (var i in p)
					if (p[i] < 1)
						delete p[i];
				return Object.keys(p).length < 1;
			},
			lang: p => p === 'en',
			canreply: p => p === 'everyone',
			maybesens: p => !p
		};
		function cleanup(o,x=excludeable) { // get rid of null or redundant values (no metrics)
			Object.keys(o).forEach(i=>{
				if ((x[i] ?? x[null])(o[i],o,i))
					delete o[i];
			});
		}
		const field_types = {
			"timestamp": "date",
			"statuscode": "int",
		}
		function csvf2json(_) {
			var list = Array.from(_);
			var fields = list.shift();
			return list.map(e=>{
				var o = {};
				e.forEach((val,i)=>{
					var col = fields[i];
					switch (field_types[col])
					{
						case 'int':
							val = (val === '-') ? null : parseInt(val);
							break;
						case 'date':
							val = new Date(...common_regex.datefmt.exec(val).slice(1).map((x,i)=>{
								if (i===1) x--; // STUPID!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
								return x;
							}));
							break;
					}
					o[col] = val;
				});
				return o;
			});
		}
		return { excludeable, cleanup, csvf2json };
	})(),
	(async()=>{
		/**
		*	Concatenate regex patterns into a singular regex.
		*	@param {...RegExp} rs
		*	@returns 
		*/
		function concat_regex(...rs) // maybe make general toolbox style package with these specific funcs
		{
			var flags = '';
			var src = '';
			rs.forEach((r,i)=>{
				if (!(r instanceof RegExp))
					throw new Error("Parameter "+i+" "+String(r)+" is not regex");
				flags += r.flags;
				var s = r.source;
				if (s.startsWith('^') && i > 0) // ONE THING, I
					s = s.slice(1);
				if (s.endsWith('$') && i < rs.length-1)
					s = s.slice(0,-1);
				src += s;
			});
			// inb4 modify source when merging where if case insensitive, change all letters in source to include upper and lower case
			// too lazy to figure out the flags part myself https://stackoverflow.com/questions/185510
			return new RegExp(src, flags.split("").sort().join("").replace(/(.)(?=.*\1)/g, ""));
		}
		function make_group(regex, name='', opt=false)
		{
			return new RegExp("("+(name!==''?('?<'+name.replace(/[<>]/g,'\\$&')+'>'):'')+regex.source+")"+(opt?'?':''), regex.flags);
		}
		const esc4rgx = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // why does everyone lie to me
		function key_collapse(dump,adj_keys) {
			var build = [];
			adj_keys.forEach(k=>build.push(
				concat_regex(make_group(/\t+/),/"/,make_group(new RegExp(esc4rgx(k))),/": /,make_group(/.+/),/$\n/gm)
			)); // TODO: MAKE OPTIONAL TO AVOID MULTIPLE CALL HACK (...,adj_keys,passive)
			var pattern = concat_regex(...build);
			var res = dump;
			var cap;
			while ((cap = pattern.exec(res)) !== null)
			{
				var insert = [];
				var cc = Array.from(cap).length;
				for (var i = 2; i < cc; i += 3)
					insert.push('"'+cap[i]+'": '+cap[i+1]);
				// turn this ^ into single line using
				// var insert = Array.from(cap).filter((_,i)=>i>=2&&(i-2)%3===0&&_!==undefined);
				// and map
				insert = cap[1]+insert.join(' ')+'\n';
				res = res.insert(cap.index, insert, cap[0].length);
				pattern.lastIndex -= cap[0].length - insert.length;
			}
			return res;
		}
		const short_array = concat_regex(
			/^(?<i>\s*)\[($\n^\s*(.*))/,
			...(new Array(2).fill(make_group(/,$\n^\s*(.*)/,'',true))),
			/$\n\s*\](,)?/gmi
		);
		function array_collapse(dump) {
			var res = dump, cap;
			var test = concat_regex(short_array);
			// forgot i can do replace, but i need time to think about it lol
			while ((cap = test.exec(res)) !== null)
			{
				// want to see if this can be cancelled if the line gets too wide
				var insert = Array.from(cap).filter((_,i)=>i>=3&&(i-3)%2===0&&_!==undefined);
				//insert.reduce((a,b)=>a.length+b.length+2)+4+1 //asdf asdf asdf asdf asdf
				insert = cap[1]+'[ '+insert.join(', ')+' ]'+(cap[cap.length-1]??'');
				res = res.insert(cap.index, insert, cap[0].length);
				test.lastIndex -= cap[0].length - insert.length; // STUPID
			}
			return res;
		}
		/**
		*	GLOB CLUTTER
		*	@type Object.<string, RegExp>
		*/
		const common_regex = map((r,_,t)=>concat_regex(...(
			Array.isArray(r) ? r.map(s=>typeof s==='string'?t[s]:s) : [r]
		)), { // desperate again but also total mess
		//	ci:				/(?:)/i, // ...
			http_proto:		/^(https?:\/{2}\/*)(www\.)?/i,
			archive_domain:	/web\.archive\.org\/web\//i,
			datefmt:		[/^(\d{4})/,...(new Array(5).fill(/(\d{2})/)),/$/],
			t_co:			['http_proto',/t\.co\/[A-Z0-9]+/i],
			capture_url:	['http_proto','archive_domain','datefmt',/((i[mf]|oe)_)?\//],
			profile_url:	['http_proto',/twitter\.+com\/+(%23!)?[A-Z0-9_]+/i],
			status_url:		['profile_url',/\/+status\/+(?<status>\d+)(?!\/+(photo|video))(\/*|\?.*)$/i],
			status_archive:	['capture_url','status_url'],
			excks:			['capture_url','http_proto',/x\.com/i],
		});
		common_regex.original_url = concat_regex(make_group(common_regex.capture_url,'capture',true),/(?<target>.+)$/i);
		async function expand(url)
		{
			// doesn't matter what the destination or its status is, just get the URL it points to
			if (!common_regex.t_co.test(url))
				return url;
			try {
				var req = await fetch(url, {
					method: "HEAD",
					redirect: "manual"
				});
				if (req.statusCode >= 400)
				{
					error("Failed request "+url);
					return url;
				}
				return req.headers.get("location");
			} catch(e) {
				error(e);
				return url;
			}
		}
		async function uncloak(text)
		{
			var cap, res = text, test = concat_regex(
				make_group(concat_regex(/*HACK*//(?:)/,common_regex.capture_url),'capture',true),
				make_group(concat_regex(/*HACK*//(?:)/,common_regex.t_co),'target'), /(?:)/gmi);
			while ((cap = test.exec(res)) !== null)
			{
				var repl = await expand(cap[0]);
				if (repl === null)
				{
					error(cap[0]);
					error(repl);
					continue;
				}
				res = res.insert(cap.index, repl, cap[0].length);
				test.lastIndex -= cap[0].length - repl.length;
				// make function just for async stuff like this or whatever
			}
			return res;
		}
		// do bracket_collapse, because crazy
		return { common_regex, concat_regex, make_group, key_collapse, array_collapse, expand, uncloak };
	})(),
	(async()=>{
		const selector_bases = {
			bs4_tweet: 'div.tweet[data-tweet-id="%i"]', // .permalink-tweet
			bs4_stats: 'div.tweet-stats-container>ul.stats>li.js-stat-%1>a', // lol
			bs4_stat_sel: name=>({
				select: format(selector_bases.bs4_stats, name),
				value: o=>parseInt(o.getAttribute('data-tweet-stat-count'))
			}),
			canon_url: ['html','head'].map(s=>s+'>link[rel="canonical"]').join(','),
			starts_breaking: 'div[itemprop="hasPart"]',
			match_id: 'meta[itemprop="identifier"][content="%i"]', // HACKY AND STUPID!!!!!
			statz_2022: p=>({
				select: [selector_bases.starts_breaking, 'div[itemprop="interactionStatistic"]', 'meta[itemprop="name"][content="'+p+'"]'],
				has: selector_bases.match_id, direct: true,
				value: o=>parseInt(o.parentNode.querySelector('meta[itemprop="userInteractionCount"]').getAttribute('content'))
			}),
			hate_this_site: (proc=placebo, ...p) => ({
				select: [selector_bases.starts_breaking, ...p],
				has: selector_bases.match_id,
				value: o=>proc(o.getAttribute('content'))
			}),
			meta_tag: key => ({
				select: 'meta[property="'+key.replaceAll('"','\\"')+'"]',
				value: o=>dequote(o.getAttribute('content'))
			}),
			god_help: e=>unesc(e.innerText),
			stupid_integer: a => o => BigInt(o.getAttribute(a)), // ACTUAL AUTISM
			hate_wm: o=>(o._wm_href!==undefined?o._wm_href:o.getAttribute('href'))
		}, property_scanners = {
			// covering captures pre-client-side-javascript-destruction
			text: {
				important: true,
				tree: [
					{ // from top to down, most expected and rawest form of property to most unusual if upper forms are missing
						select: [selector_bases.bs4_tweet, "p.tweet-text"],
						value: "innerText" // get from attribute or text in node
						// ^ string as key or call function on object (o)=>(o.getAttribute(...))
						// if failed to find, don't store it :(
					},
					{
						select: [selector_bases.starts_breaking, 'div[data-testid="tweetText"]>span'],
						has: selector_bases.match_id, // HACKY AND STUPID!!!!!
						value: "textContent"
					},
					selector_bases.meta_tag("og:description"),
					selector_bases.meta_tag("description")
				]
			},
			quoting: [
				{
					select: [selector_bases.bs4_tweet, "div.QuoteTweet", "div.QuoteTweet-container", "QuoteTweet-innerContainer"],
					value: selector_bases.stupid_integer('data-item-id')
				},
			],
			media: [
				{
					select: [selector_bases.bs4_tweet, "div.AdaptiveMedia-container"],
					value: async (c,id)=>{
						var ml = Array.from(c.querySelectorAll('img')).map(e=>({
							type: 'photo',
							url: e._attrs.src,
							alt: e.getAttribute('alt')
						}));
						if (c.querySelector('.AdaptiveMedia-videoContainer') !== null)
						{
							var v = await fetch(ns+'0js_/https://api.twitter.com/1.1/videos/tweet/config/'+id+'.json');
							if (v.ok)
							{
								v = v.json();
								ml.push(v);
							}
						}
					}
				},
			],
			op: [
				{ select: selector_bases.bs4_tweet, value: selector_bases.stupid_integer('data-user-id') },
				selector_bases.hate_this_site(BigInt, 'div[itemprop="citation"]', 'meta[itemprop="identifier"]'), // ??????
				selector_bases.hate_this_site(BigInt, 'div[itemprop="author"]', 'meta[itemprop="identifier"]'),
			],
			username: [
				{ select: selector_bases.bs4_tweet, value: 'data-screen-name' },
				selector_bases.hate_this_site(placebo, 'div[itemprop="citation"]', 'meta[itemprop="additionalName"]'), // from retweets
				selector_bases.hate_this_site(placebo, 'div[itemprop="author"]', 'meta[itemprop="additionalName"]'),
			],
			id: [
				{ select: selector_bases.bs4_tweet, value: selector_bases.stupid_integer('data-tweet-id') },
				selector_bases.hate_this_site(BigInt, 'meta[itemprop="identifier"]'),
			],
			date: {
				important: true,
				tree: [
					{
						select: [selector_bases.bs4_tweet, "._timestamp"].join(' '),
						value: o=>new Date(parseInt(o.getAttribute('data-time-ms')))
					},
					selector_bases.hate_this_site(p=>new Date(p), 'meta[itemprop="datePublished"]'),
				]
			},
			"stats.liked_by": {
				select: [ selector_bases.bs4_tweet, 'ul.stats', 'li.avatar-row' ],
				value: e=>Array.from(e.querySelectorAll('a').map(i=>({
					id: BigInt(i.getAttribute('data-user-id')),
					name:i.getAttribute('original-title'),
					handle:/\/([A-Z0-9_]+)$/i.exec(i.getAttribute('href'))[1]
				})))
			},
			"stats.likes": [
				selector_bases.bs4_stat_sel('favorites'),
				selector_bases.statz_2022('Likes'),
			],
			"stats.rts": [
				selector_bases.bs4_stat_sel('retweets'),
				selector_bases.statz_2022('Retweets'),
			],
			"stats.quotes": [
				selector_bases.statz_2022('Quotes'),
				// this might've not been made a separate metric from retweets before 2022 despite what would now be
				// considered 'quotes' unless actual quoting labelled as plain retweets was actually just pasting the
				// link for a source tweet
				// i was clean of using twitter for 2 years before being able to get a new one
			],
			"stats.replies": [
				{
					select: [selector_bases.bs4_tweet, 'div.ProfileTweet-action--reply span.ProfileTweet-actionCountForPresentation'].join(' '),
					value: o=>(isNaN(o)?0:parseInt(o)) // these number processing funcs automatically trim blank space like .trim()
				},
				selector_bases.hate_this_site(parseInt, 'meta[itemprop="commentCount"]'),
				selector_bases.statz_2022('Replies'),
			],
			// capturing image URLs from HTML will probably be a half nightmare at this rate
			replyto: [
				{
					select: selector_bases.bs4_tweet,
					value: o=>{
						var val = o.getAttribute('data-conversation-id');
						if (o.getAttribute('data-is-reply-to') === 'true')
							return;
						if (val === o.getAttribute('data-tweet-id')) // god help
							return null;
						// https://web.archive.org/web/20190921143748/https://twitter.com/322ahsiws/status/1170006750558412801
						return isNaN(val) || val === null ? null : BigInt(val);
					}
				},
				selector_bases.hate_this_site(p=>BigInt(common_regex.status_archive.exec(p).groups.status), 'meta[itemprop="isPartOf"]'),
			],
			captime: [
				{ // need to get this some way and not have to rely on the inserted wb toolbar
					select: selector_bases.canon_url,
					value: o=>{
						var link = selector_bases.hate_wm(o), caps = common_regex.capture_url.exec(link);
						if (caps === null)
						{
							error("WHY?!?!", link);
							return null;
						}
						return new Date(...caps.slice(3,9)); // I'M STUPID
					}
				},
				{
					select: 'meta[property="og:url"]',
					value: o=>{
						var link = o.getAttribute('content'), caps = common_regex.capture_url.exec(link);
						if (caps === null)
						{
							error("WHY?!?!", link);
							return null;
						}
						return new Date(...caps.slice(3,9));
					}
				},
			],
			capture: {
				important: true,
				tree: [
					// i've locked myself into this....,
					// but also to have it stored inside the capture helps decentralized page downloads
					// have a concrete record of the source... UNLESS IT'S PAST 2022!!
					// (text can't be grabbed at that point anyway, screw javascript, as i write in javascript)
					{
						select: selector_bases.canon_url,
						value: selector_bases.hate_wm
					},
					selector_bases.meta_tag("og:url"),
				]
			},
			thumb: [ selector_bases.meta_tag("og:image") ], // TODO: don't write if matching pfp
		}, user_scanners = {
			id_str: [
				{
					select: selector_bases.bs4_tweet,
					value: 'data-user-id'
				},
				selector_bases.hate_this_site(BigInt, 'div[itemprop="author"]', 'meta[itemprop="identifier"]')
			],
			screen_name: [
				{
					select: selector_bases.bs4_tweet,
					value: 'data-screen-name'
				},
				selector_bases.hate_this_site(placebo, 'div[itemprop="author"]', 'meta[itemprop="additionalName"]')
			],
		}, bio_scanners = { // why
			name: [
				{
					select: ['#page-container', '.ProfileHeaderCard', '.ProfileHeaderCard-nameLink'],
					has: 'a.PermalinkProfile-overlay[href$="%i"]',
					value: selector_bases.god_help
				},
				selector_bases.hate_this_site(placebo, 'div[itemprop="author"]', 'meta[itemprop="givenName"]')
			],
			description: {
				select: ['#page-container', '.ProfileHeaderCard', '.ProfileHeaderCard-bio'],
				has: 'a.PermalinkProfile-overlay[href$="%i"]',
				value: selector_bases.god_help
			},
			location: {
				select: ['#page-container', '.ProfileHeaderCard', '.ProfileHeaderCard-location', '.ProfileHeaderCard-locationText'],
				has: 'a.PermalinkProfile-overlay[href$="%i"]',
				value: selector_bases.god_help
			},
			url: {
				select: ['#page-container', '.ProfileHeaderCard', '.ProfileHeaderCard-url', '.ProfileHeaderCard-urlText', '.u-textUserColor'],
				has: 'a.PermalinkProfile-overlay[href$="%i"]',
				value: 'title'
			},
			created_at: {
				select: ['#page-container', '.ProfileHeaderCard', '.ProfileHeaderCard-joinDate', '.ProfileHeaderCard-joinDateText'],
				has: 'a.PermalinkProfile-overlay[href$="%i"]',
				value: e=>{
					return new Date(Array.from(/(?<time>^\d+[:\.]\d+(?: [AP]M)?) - (?<date>.+)/i.exec(e._rawAttrs.title)).slice(1).reverse().join(' '));
				}
				// 3:15 PM - 23 Jun 2014
			},
			//profile_background_color: {
			//	select: ['#page-container', '.ProfileHeaderCard', '.ProfileHeaderCard-nameLink'],
			//	has: 'a.PermalinkProfile-overlay[href$="%i"]',
			//	value: e=>"#"+(Array.from((/rgb\((\d{1,3}),(\d{1,3}),(\d{1,3})\)/).exec(window.getComputedStyle/*<-- FIND EQUIVALENT*/(e).color)).slice(1).map(e=>e.toString(16).padStart(2,'0')))
			//},
		}; 
		return { selector_bases, property_scanners, user_scanners, bio_scanners };
	})(),
	(async()=>{
		const node_props = [
			"textContent",
			"innerHTML",
			"innerText",
		];
		async function scrape(doc, scanner, id, bail_if_missing=[]) {
			var builder = {};
			var scanners = {};
			var no_hope = false;
			for (var key in scanner)
			{
				var q = scanner[key], sel = null, acc = null, found = false, worked = null;
				if (q.hasOwnProperty('select') && q.hasOwnProperty('value'))
					q = [ q ];
				if (Array.isArray(q))
					q = { tree: q };
				for (var i = 0; i < q.tree.length; i++)
				{
					var qs = q.tree[i].select;
					if (Array.isArray(qs))
						qs = qs.join(' ');
					sel = doc.querySelector(qs.replaceAll('%i',id.toString()));
					if (!sel)
						continue;
					// HACKY AND STUPID!!!!!
					if (q.tree[i].hasOwnProperty('has')) // how fitting
					{
						qs = q.tree[i].select;
						var top = doc.querySelectorAll(
							Array.isArray(qs)?qs[0].replaceAll('%i',id.toString()):qs.replaceAll('%i',id.toString())
						);
						var hasnt = true;
						for (var j = 0; j < top.length; j++)
							if (top[j].querySelector(q.tree[i].has.replaceAll('%i',id.toString())) !== null)
							{
								hasnt = false;
								sel = top[j];
								if (Array.isArray(qs))
									sel = sel.querySelector((q.tree[i].direct?':scope>':'')+qs.slice(1).map(s=>s.replaceAll('%i',id.toString())).join(' '));
								break;
							}
						if (hasnt || sel === null)
							continue;
						// this was infuriating me, but i realized, there was no text (2nd tweet):
						// https://web.archive.org/web/20220705055201/https://twitter.com/ptr__WESLEY/status/1544197289941557248
						// so i guess it makes sense.....
					}
					found = true;
					acc = q.tree[i].value;
					if (typeof acc === 'string')
					{
						if (!node_props.includes(acc))
						{
							var attr = acc; // ugh
							acc = o=>o.getAttribute(attr);
						}
					}
					worked = i;
					break;
				}
				var desc = builder;
				if (!found && bail_if_missing.includes(key))
					no_hope = true;
				if (!q.important && !found)
					continue;
				var c = key.split('.');
				for (var x = 0; x < c.length; x++)
				{
					var k = c[x];
					if (x<c.length-1)
					{
						if (!desc.hasOwnProperty(k))
							desc[k] = {};
						desc = desc[k];
					}
					else
					{
						try {
							var content = (!found ? ("MISSING") : (typeof acc === 'function' ? await acc(sel,id) : sel[acc]));
							if (found && LOG_SCANNERS)
								scanners[key] = {
									worked,
									content
								}; // log which selector worked first
							if (typeof content === 'string')
								content = content.trim();
							desc[k] = content;
						} catch(e) {
							error(e.message);
							error(id);
							error(key);
							error(q.tree[worked]);
						}
					}
				}
			}
			if (LOG_SCANNERS)
			{
				if (true)
				for (var i in scanners) // die a-gnostics
				{
					var test = scanner[i];
					if (test.hasOwnProperty('select') && test.hasOwnProperty('value'))
						test = [ test ];
					if (Array.isArray(test))
						test = { tree: test };
					test = test.tree;
					scanners[i] = {
						content: scanners[i].content,
						worked_index: scanners[i].worked,
						worked: test[scanners[i].worked].select,
						last: test.length-1
					};
				}
				builder._scanners = scanners;
			}
			if (no_hope)
			{
			//	log(doc.innerHTML);
				return null;
			}
			return builder;
		}
		return { scrape };
	})(),
	(async()=>({
		/**
		*	@param {object} a
		*	@param {object} b
		*	@param {Array<string>} x Ignore keys
		*	@returns Object differences to print
		*/
		deduce: function(a,b,x=[]) { // diff style printing
			a = {...a};
			b = {...b};
			x.forEach(k=>{
				if (a.hasOwnProperty(k))
					delete a[k];
				if (b.hasOwnProperty(k))
					delete b[k];
			});
			var diff = detailedDiff(a,b);
			diff.first = a;
			var style = {
				first: { prefix: ' ', color: 'lightgray' },
				added: { prefix: '+', color: 'lime' },
				deleted: { prefix: '-', color: 'red' },
				updated: { prefix: '=', color: [127, 213, 250] }
			}
			var noDiff = true;
			Object.keys(style).forEach(s=>{
				if (s === 'first')
					return;
				if (Object.keys(diff[s]).length > 0)
					noDiff = false;
			});
			return (noDiff ? '' : ('\n'+Object.keys(style).map(s=>Bun.color(style[s].color,'ansi')+
				style[s].prefix+inspect(JSON.parse(JSON.stringify(diff[s]))/*disgusting*/,100,null)).join('\n')+'\n\x1b[0m'));
		},
		/**
		*	turn normally single standing property in an object into an array if checked
		*	with another object that also has a same singular property but different value
		*	and merge both objects' values into the array
		*	@param {object} old_obj Object with old properties
		*	@param {object} new_obj Object with new properties
		*	@param {*} prop Property to merge
		*	@param {function(object,*):any} format Value formatter
		*	@param {function(object,object,*):boolean} do_if Conditional
		*	@returns {void}
		*/
		mergeSingularity: function(old_obj, new_obj, prop, format = (o,p) => o[p], do_if = () => true) {
			if (!old_obj.hasOwnProperty(prop) || !new_obj.hasOwnProperty(prop))
				return;
			if (!do_if(old_obj,new_obj,prop))
				return;
			if (!Array.isArray(old_obj[prop]))
				old_obj[prop] = [format(old_obj,prop)];
			old_obj[prop].push(format(new_obj,prop));
			delete new_obj[prop];
		},
		/**
		*	@param {*} Obj Thing
		*	@param {function} Do Runs if object isn't null
		*	@param {function} Else Runs if object is null
		*/
		With: async function(Obj,Do,Else=()=>{}) {
			if (Obj === null ||
				Obj === undefined ||
				typeof Obj === 'undefined' ||
				(typeof Obj === 'object' && Object.keys(Obj).length === 0)) // DIE DIE DIE DIE DIE DIE DIE DIE
				return await Else(Obj);
			else
				return await Do(Obj);
		}, mergers: [
			{ props: ['stats','_scanners'], merger: (o,p) => ({_time: o.date ?? o.captime, /*_cap: o.capture,*/ ...o[p]}) },
			{ props: ['capture','captime'], merger: (o,p) => o[p] },
			{ props: ['format','replyto'], merger: (o,p) => [o.date ?? o.captime, o[p]] },
		]
	}))()
])).then(r=>{
	r.forEach(o=>Object.assign(globalThis,o));
	console.timeEnd("defines");
});
var LOG_SCANNERS = Bun.env.LOG_SCANNERS==='1';
var LOG_HTML_RES = Bun.env.LOG_HTML_RES==='1';
var INFECTIOUS = Bun.env.INFECTIOUS==='1';
// (save tweets not belonging to the target user in the captures), check /i/status in the loop (totally good idea, but i was probably thinking using existing ids)
// ===2, crawl visible user profiles too?

// for 2015 timeline: Array.from(document.querySelectorAll('#timeline #stream-items-id .tweet.original-tweet')).map(e=>e.getAttribute('data-tweet-id'))
// should've also been doing same-user replies because they could also not be captured as permalinks
const best_fields = ["original","mimetype","statuscode","timestamp"], no_errors = /[45]..|30[12]/;
const _2XX_only = "!statuscode:"+(no_errors.source); // REDIRS MAKING ME SCHIZOPHRENIC, BUT SOMEHOW PARSED AS BROKEN PAGES
// ^ filter this common stuff because i then wonder what other specific codes get saved and in what scenarios
const host = "https://web.archive.org/", ns = host+"web/";
// also scrape profile timeline
// endless loading was being captured !??!?! https://web.archive.org/web/20190601042926/https://twitter.com/wezinator35
// https://web.archive.org/web/*/https://twitter.com/i/profiles/show/Wezinator35/timeline/tweets*
// and here https://web.archive.org/web/20130607042200/https://twitter.com/OrdinaryGamers
// https://web.archive.org/web/20130607042216/https://twitter.com/i/profiles/show/OrdinaryGamers/timeline/with_replies?include_available_features=1&include_entities=1&max_id=339238727652106239
const api_url = (endp,params,filter=[]) => (host+escape(endp)+'?'+q(params)+(filter.map(s=>'&filter='+s.replaceAll('&','%26')).join('')));
// should do archive.ph too, if even viable to automatically grab stuff from
// and nitter (the only contribution graf has ever brought to the interwebs is having a continuously working instance)
// new TODO: make array of archive hosts and how to parse them (+url search) to get to the core data required, because i aint rewriting jack
// and i don't want to deal with javascript from advanced web replays (like archive.ph or GA) to load freaking plain text

//const probably_missing = ["source", "truncate"];
// some totally good users to test (maybe actually because of varying data, but also, LOTS OF DOWNLOADING!):
// 322ahsiws, ptr__WESLEY
var gc_interval = 0;
var as_interval = 50;
var periodic_save = true;
// you may be old but are you this old https://web.archive.org/web/*/https://twitter.com/#!*
// appears to redirect it to normal profile url, what even was AJAX
log("Processing "+user_target);
if (user_target.startsWith('@'))
	user_target = user_target.substr(1);
var test = {}; // collection test
var archive = {
	users: {}
};
if (!INFECTIOUS)
	archive.tweets = test;
// (\/+(likes|retweets(\/+with_comments)?))?
do {
	var entrylist = null;
	log("Loading "+user_target+"/status/*");
	// https://archive.org/developers/wayback-cdx-server.html
	// https://web.archive.org/cdx/search/xd?output=json&fl=mimetype,statuscode,timestamp&filter=!statuscode:[45]..|301|-&url=http://twitter.com/pewdiepie/status/368867039495979009
	// https://web.archive.org/cdx/search/xd?output=json&matchType=prefix&fl=original,mimetype,statuscode,timestamp&filter=!statuscode:[45]..|301|-&matchType=prefix&url=http://twitter.com/322ahsiws/status/
	// ^ HIDDEN IN PLAIN SIGHT!!
	// http://docs.oracle.com/javase/6/docs/api/java/util/regex/Pattern.html
	// google suggests that syntax doesn't change much besides stuff involving ^$
	// gzip setting is not working
	var req = await fetch(api_url("cdx/search/xd", { // showResumeKey for paginating, but i don't care to implement that right now
		output: "json", url: "twitter.com/"+user_target+"/status/", matchType: "prefix", fl: best_fields.toString()
	}, [ _2XX_only, '!mimetype:warc/revisit' ]));
	if (!req.ok)
	{
		error('Failed request (entrylist): '+req.status+' '+req.statusText+'');
		continue;
	}
	entrylist = await req.json();
	await loading;
	assert(entrylist, "Entry list not valid.");
	if (entrylist.length < 1)
	{
		error("No URLs found under user "+user_target+".");
		break;
	}
	log("Number of captures got: "+(entrylist.length-1));
	log("Sorting...");
	entrylist = csvf2json(entrylist).
		filter(e=>common_regex.status_url.test(e.original)).filter(e=>!no_errors.test(e.statuscode)). // stupid
	//	filter((e,i,a)=>a.findIndex(o=>Object.keys(diff(e,o)).length===0)===i). // getting exact duplicates
		sort((a,b)=>{ // why https://stackoverflow.com/a/65435486
			a=BigInt(common_regex.status_url.exec(a.original).groups.status);
			b=BigInt(common_regex.status_url.exec(b.original).groups.status);
			if (a>b) return 1; else if (a<b) return -1; else return 0;
		}).sort((a,b)=>a.timestamp.getTime()-b.timestamp.getTime());
	
	var els = entrylist.length.toString();
	for (var i = 0; i < entrylist.length; i++)
	{
		var	req, /* forgot to apply timestamp value to the capture url, uhhhh */
			cap = ns+wbts(entrylist[i].timestamp)+"id_/"+entrylist[i].original,
			// I HATE THIS STUPID WEBSITE
			// https://wiki.archiveteam.org/index.php/Internet_Archive#:~:text=id_%20Identity%20%2D%20perform,toolbar%20upon%20loading.
			// id_ doesn't transform original links to have WM prefix
			// NOW js_ IS PUTTING JAVASCRIPT TRASH AT THE TOP OF THE FILE
			ct = new Date(
				req.headers.get("x-archive-orig-last-modified") ??
				req.headers.get("x-archive-orig-date") ??
				req.headers.get("memento-datetime")
			);
		var teststr = '('+wbts(entrylist[i].timestamp)+'/'+id+')';
		try {
			req = await fetch(cap);
		} catch(why) {
			error('Failed request (status '+teststr+')');
			error(why);
			continue;
		}
		var type = getExtension(req.headers.get('content-type'));
		var id = BigInt(common_regex.status_url.exec(entrylist[i].original).groups.status);
		// 2024-01-01T00:00:00.000Z
		var status = null;
		var user = null;
		
		if (!req.ok)
		{
			// has json (redirect), wtf????: 20240516063915/ptr__WESLEY/status/1790994930917159079
			error('Failed request (status '+teststr+'): '+req.status+' '+req.statusText+'');
			if (LOG_HTML_RES && /^html?$/i.test(type))
				log(req);
			continue;
		}
		// in a case of scraping multiple accounts, if got two handles of the same account, should probably merge into one array
		
	//	log(id.toString(36) + ' ' + type);
		w('\r'+' '.repeat(58)+"Status: "+id+" ("+id.toJSON()+")\r");
		switch (type)
		{
			case 'htm': // who uses this spelling (idiots)
			case 'html':
			//	log(status);
			//	w("\ngot html: "+entrylist[i].original);
				// hmm https://bun.sh/docs/runtime/env#configuring-bun
				var doc = parse(await req.text());
				doc.querySelectorAll('.u-hidden').forEach(e=>e.remove());
				doc.querySelectorAll('.Emoji--forText').forEach(e=>e.replaceWith(parse('<span>'+esc(e.getAttribute('alt'))+'</span>')));
				status = await scrape(doc, property_scanners, id, ['text']);
			//	status.id = BigInt(status.id);
			//	user = scrape(doc, user_scanners, id, []);
				// need to find a way to skip over the anonymously scraped page captures
				// that got destroyed by javascript on the twitter domain
				if (status === null || 
					(status.hasOwnProperty('text') && status.text === '' &&
					(status.media === null || (Array.isArray(status.media) && status.media.length < 1))))
				{
					if (common_regex.excks.test(req.url))
						error('\x1b[91mX.COM REDIRECT, CAN\'T USE!!! '+teststr+'\x1b[0m');
					else if (doc.querySelector('div[aria-label="Loading…"]') !== null)
					{
						error('\x1b[91mEWWWWWWWW JAVASCRIPT!!! '+teststr+'\x1b[0m');
					//	error(doc.querySelector('div[aria-label="Loading…"]'));
					}
					else
					{
						error('\x1b[91mCould not get necessary information '+teststr+'\x1b[0m');
						error(status);
					}
					// why: https://web.archive.org/web/20220513215236/https://twitter.com/ptr__WESLEY/status/1525232543104114700
					continue;
				}
				if (status.hasOwnProperty("username") && status.username.toLowerCase() !== user_target.toLowerCase())
				{
					error("Username mismatch: "+status.username+" =/= "+user_target);
					continue;
				}
				user = {
					...(await scrape(doc, user_scanners, id, ['id_str'])),
					bio: await scrape(doc, bio_scanners, user_target) // HACK
				};
				if (LOG_SCANNERS)
				{
					status._scanners.user = user._scanners;
					status._scanners.user.bio = user.bio._scanners;
				}
				user = { ...user, ...user.bio };
				cleanup(user);
				delete user.bio;
				// WHY WON'T IT SET TO NULL WHEN Object.keys(user) === 0?!?!?!?!?!?!?!?!?!?!?!?!?!?!?!?!
				delete status.id; // not needing right now when its in a kv based list
				delete status.username; // BLOOOOOOOT
				break;
			case 'json':
				var res = null;
				try {
					res = await req.json();
				} catch (ex) {
					error(ex);
					error(await (await fetch(cap)).text());
					continue;
				}
				if (res.hasOwnProperty('retweeted_status'))
				{
					error("Retweet: "+res.id_str+", skipping");
					// move tweets of retweets to own place and make array of users found retweeting it
					continue;
				}
				var op = null;
				// skip if not actually by this user because somehow it redirects to others' tweets and if id doesn't match, same with HTML......
				// or if it's because they retweeted it..? seeing names that were mutual to an account a lot
				var extradata = null;
				if (res.hasOwnProperty('data')) // wtf is this https://web.archive.org/web/20221210111551/https://twitter.com/ptr__WESLEY/status/1601536165697310720
				{
					extradata = res.includes;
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
							{
								res.in_reply_to_status_id_str = res[rr][k].id;
								break; // ???
							}
					}
					res = {
						...res,
						...(res.public_metrics ?? {})
					};
					if (res.hasOwnProperty('tweets'))
					{
						var why = res.tweets.find(e=>e.id===id);
						delete res.tweets;
						Object.assign(res, why);
					}
					delete res.public_metrics;
				}
				extradata = extradata ?? {};
				if (extradata.hasOwnProperty('users'))
				{
					res.users = extradata.users;
					res.users.forEach(e=>e.id_str=e.id);
					delete extradata.users;
				}
				op = (res.user ?? {}).id_str ?? op;
			//	else
			//		log(inspect(res, 100, null, true));
			//	log(res);
				status = {
				//	id: BigInt(res.id_str),
					op: BigInt(op),
				//	date: new Date(res.created_at),
					date: new Date(res.timestamp_ms === undefined ? res.created_at : parseInt(res.timestamp_ms)),
					text: res.text, src: res.source, capture: req.url,
					replyto: res.in_reply_to_status_id_str === null ? null : BigInt(res.in_reply_to_status_id_str),
					stats: {
						likes: res.favorite_count ?? res.like_count,
						rts: res.retweet_count,
						quotes: res.quote_count,
						replies: res.reply_count,
						bmarks: res.bookmark_count ?? 0,
						views: res.impression_count ?? null
					},
					quote: res.is_quote_status ?? null, geo: res.geo ?? null,
					coords: res.coordinates ?? null, place: res.place ?? null,
					lang: res.lang ?? null, trunc: res.truncated, captime: entrylist[i].timestamp, // ..........
					canreply: res.reply_settings ?? null, maybesens: res.possibly_sensitive ?? null,
					alt: (res.note_tweet??{text:null}).text,
					edits: (res.edit_history_tweet_ids ?? [null]).slice(1).map(BigInt) // guessing goes from oldest to newest
				};
				if (res.hasOwnProperty("entities"))
				{
					for (var p in entity_procs)
						With(res.entities[p],(o)=>entity_procs[p](o,status));
				//	log(res.entities);
				//	log(status);
				}
			//	log(req);
			//	log(res);
			//	w(res.timestamp_ms+"\r");
				user = res.hasOwnProperty('users') ? res.users.find(e=>BigInt(e.id)===BigInt(op)) : res.user;
				if (res.hasOwnProperty("extended_tweet"))
					status.text = res.extended_tweet.full_text;
				//if (res.hasOwnProperty("includes")) // uhhh
				{
					if (extradata.hasOwnProperty("media"))
					{
						if (!status.hasOwnProperty("media"))
							status.media = extradata.media;
						else
							error('extra media data', status.media);
					}
				}
				var missed_something = false;
				var important = (o=>{ // maybe not
					var x = {};
					Object.keys(o)
						.filter(e => common_props.indexOf(e) === -1 &&
							!(o[e] === null || o[e] === undefined || !Object.hasOwn(o[e])))
						.forEach(e => (missed_something = true, i[e] = o[e]));
					return x;
				})(res);
				if (missed_something)
				{
					log("\n\x1b[91mMissed properties:\x1b[0m");
					log(inspect(important, 100, null, true));
				}
				break;
			default:
				error("unknown type from status "+id+": "+type);
				continue;
		}
	//	log(cap);
	//	log(user);
	try {
		await With(user,async()=>{ // WITH YOUUUUUUUUUUU
			var user_id = BigInt(user.id_str);
			user.captime = status.captime; // HACK!!
			if (user.hasOwnProperty('url') && user.url !== null)
				user.url = await expand(common_regex.original_url.exec(user.url).groups.target);
			if (user.hasOwnProperty('public_metrics'))
				user = {...user, ...user.public_metrics};
			if (user.hasOwnProperty('pinned_tweet_id'))
			{
				user.pinned_tweet = BigInt(user.pinned_tweet_id);
				delete user.pinned_tweet_id;
			}
			delete user.public_metrics;
			var idstr = user_id.toJSON();
			if (!archive.users.hasOwnProperty(idstr))
			{
				var new_user = archive.users[idstr] = {
					handle: user_target,
					bio: {
						joined: user.hasOwnProperty('created_at') ? new Date(user.created_at) : null,
						captime: user.captime, // HACK!!
						// https://youtube.com/clip/UgkxI6PH4Hgu4of44nqnpU1T8Mo31AyGTI1V
					}, stats: {captime: user.captime}
				};
				if (isNaN(new_user.bio.captime))
					delete new_user.bio.captime;
				bio_props.forEach(prop=>{
					if (user.hasOwnProperty(prop))
						new_user.bio[prop]=user[prop];
				});
				var rename = { // WHY, YOU LOSERS NEED TO FIGURE OUT HOW TO STANDARDIZE THIS @#%^#!~!!!!!!!!!!!!
					favourites_count: 'like_count', // better names though
					statuses_count: 'tweet_count'
				};
				for (var k in rename)
					if (user.hasOwnProperty(k))
						user[rename[k]] = user[k];
				ustats_props.forEach(prop=>{
					if (user.hasOwnProperty(prop))
						new_user.stats[prop]=user[prop];
				});
			}
			else
			{
				bio_props.forEach(prop=>mergeSingularity(archive.users[idstr].bio,user,prop,...bio_mergers));
				ustats_props.forEach(prop=>mergeSingularity(archive.users[idstr].stats,user,prop,...bio_mergers));
				// collapse stats block with one line keys
			}
		},()=>{
			if (type === 'json')
				error("user somehow missing",cap);
		});
	} catch (e) {
		error(e);
		error(user);
		error(Object.keys(user).length);
	}
		status.text = await uncloak(unesc(status.text));
		cleanup(status);
		w('\x1b[35m  ['+(i+1).toString().padStart(els.length)+'/'+els+']\x1b[0m '+
			'\x1b[33m'+type.padEnd(4)+' \x1b[36m'+(isNaN(status.date)?'MISSING DATE??':status.date.toISOString())+'\x1b[0m\r');
		status.format = type;
		if (INFECTIOUS && !(archive.users[op].hasOwnProperty('tweets')))
			archive.users[op].tweets = {};
		var output = INFECTIOUS ? archive.users[op].tweets : test;
		var idstr = id.toJSON();
		if (output.hasOwnProperty(idstr))
		{
			// compare different values between snapshots like stats
			var old_capture = output[idstr];
			w('    got duplicate ('+wbts(ct)+'/'+id+')\r');
			//w(deduce(old_capture,status,['captime','capture','_scanners','thumb']));
			var d = detailedDiff(old_capture,status);
			d = { ...(d.added??{}), ...(d.updated??{}) };
			for (var x in mergers) // works out for arrays and objects so merger names are optional
			{
				mergers[x].props.forEach(k=>{
					if (!d.hasOwnProperty(k)) return;
					mergeSingularity(old_capture, d, k, mergers[x].merger);
					delete status[k];
				});
			}
			Object.assign(old_capture,status);
		}
		else
			output[idstr] = status;
		if (gc_interval++ >= 50)
		{
		//	log('\n'+inspect(test, 100, null, true));
			gc_interval = 0;
			Bun.gc(true); // seriously thinking GC in javascript actually works...
		}
		if (periodic_save)
		{
			if (i % as_interval === 0 && i > 0)
			{
				//log(inspect(archive, 100, null, true));
				writeFileSync(user_target+"_statuses.json", dump(archive));
			}
		}
	//	await sleep(100); // got a 429, or that was a false alarm and how the page was actually saved.....
	}
	break;
} while (true);

//log(test);
//writeFileSync("test.xz", await compress(Buffer(64), {check:lzma.CHECK_SHA256, preset:9, synchronous:true, dict_size: 1024*1024*128, blockSize:1024*1024*64}));
Object.keys(archive.users).forEach(why=>{
	delete archive.users[why].bio.captime;
	delete archive.users[why].stats.captime;
});
//log(inspect(archive,100,null,true));
{
	var test = dump(archive);
	writeFileSync(user_target+"_statuses.json",test);
	test = array_collapse(test);
	[ // dumb
		['duration_ms','height','public_metrics'],
		['stats.likes','stats.rts','stats.replies'],
		['stats.likes','stats.replies'],
		['stats.likes','stats.rts'],
		['_time','likes','rts','replies'],
		['_time','likes','replies'],
		['_time','likes','rts'],
		['_time','likes'],
		['likes','rts','replies'],
		['likes','replies'],
		['likes','rts'],
		['id','name','handle'],
		['replyto','captime','capture'],
		['text','media','op','username'],
		['text','op','username','id','date'],
		['text','op','username'],
		['text','op','date','stats'],
		['op','date','stats'],
		['op','date','text'],
		['op','date','captime'],
		['date','replyto','captime','format'],
		['date','replyto','captime'],
		['replyto','captime','format'],
		['replyto','captime','media'],
		['replyto','lang','captime','media'],
		['replyto','lang','captime','format'],
		['replyto','lang','captime'],
		['replyto','captime'],
		['replyto','stats'],
		['date','replyto'],
		['date','captime'],
		['lang','captime','maybesens','media','format'],
		['captime','maybesens','media','format'],
		['captime','maybesens','format'],
		['captime','canreply','format'],
		['captime','media','format'],
		['captime','format'],
		['captime','media'],
		['op','date']
	].forEach(c=>{
		test=key_collapse(test,c); // MEMORY HOG!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
		Bun.gc(true);
	});
	writeFileSync(user_target+"_statuses2.json",test);
}

// stupid thing is cutting off
/*writeFileSync(user_target+"_statuses.json.xz",
	await compress((true ? JSON.stringify : serialize)(test, null, '\t'), { // bigger in compression with serialize, HOW
		preset:9, synchronous:true, check:CHECK_SHA256, // why
		dict_size: 1024*1024*128, blockSize:1024*1024*64
	})
);*/

log('\ndone (nope)');
//process.exit(0);


