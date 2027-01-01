const {test}=require("node:test"),assert=require("node:assert/strict");
const {wavDuration,mp4Header}=require("../studio-media.js");
const {duration,imageModel}=require("../video-prompt.js");
function wav(seconds=1){const bytes=22050*2*seconds,b=Buffer.alloc(44+bytes);b.write("RIFF",0);b.writeUInt32LE(36+bytes,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(22050,24);b.writeUInt32LE(44100,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(bytes,40);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);}
test("WAV duration from the real data chunk, rejected incomplete or bogus header",()=>{assert.equal(wavDuration(wav(2)),2);assert.throws(()=>wavDuration(wav().slice(0,45)));assert.throws(()=>wavDuration(new ArrayBuffer(100)));});
test("MP4 header validation",()=>{const a=Uint8Array.from([0,0,0,24,102,116,121,112,0,0,0,0]);assert.equal(mp4Header(a.buffer),true);assert.equal(mp4Header(new ArrayBuffer(12)),false);});
test("New models remain optional and Wan Fast max duration is three seconds",()=>{assert.equal(imageModel("ltx-distilled"),false);assert.equal(imageModel("wan-fast"),true);assert.equal(duration(6,"wan-fast"),3);assert.equal(duration(6,"ltx"),5);});
