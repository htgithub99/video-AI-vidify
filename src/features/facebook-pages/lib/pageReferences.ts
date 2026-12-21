// Curated from KE_HOACH_DOI_CHIEU_PAGE_MAU.md. Observations, never Page metrics.
export function referenceFor(topic:string,identity:string) {
  let zone:string|undefined;
  let note="Chưa có mẫu sát ngách. Thử một giả thuyết theo dữ liệu của Page.";
  let overrides:{angle?:string;questions?:string[];audience?:string;label?:string}={};
  if(topic==="country"||topic==="music") {
    note="Golden Hits Rewind · 523 bài gồm 200 bài gần đây. Thử mở bằng chi tiết bản thu, không suy độ dài từ đoạn trích.";
    if(/metallica|heavy metal|thrash metal/i.test(identity)){
      overrides={label:"Rock / Metal",audience:"Fan của ban nhạc và người nghe metal",angle:"Đoạn riff, bản live và ký ức buổi diễn. Không áp dụng cách kể country.",questions:["Đoạn riff nhận ra ngay","Bản live hay bản phòng thu","Kỷ niệm nghe album đầu tiên"]};
      note="Chưa có mẫu Metallica trực tiếp. Thử góc ban nhạc, chỉ học cách mở chuyện từ mẫu âm nhạc.";
    } else if(/dolly parton/i.test(identity)){
      overrides={audience:"Người hâm mộ Dolly Parton",angle:"Một bài hát hoặc sân khấu của Dolly gắn với ký ức của fan."};
      note+=" So sánh với cách kể về một nghệ sĩ của Moonlight Melodies.";
    }
  } else if(["nfl","soccer","basketball","baseball","sports"].includes(topic)){
    note="24 Page thể thao · 999 bài. Thử bản sắc đội, câu hỏi chiến thuật, tách trước và sau trận. Không suy tỷ lệ link từ đội khác.";
    if(/chiefs|arrowhead|kansas city/i.test(identity)){
      zone="America/Chicago";
      note+=" Red Kingdom Wire chỉ có 12 mẫu. Thử giờ địa phương Kansas City, chưa phải giờ vàng đã đo.";
    }
  } else if(["news","politics"].includes(topic)){
    note="5 Page thời sự · 147 bài. Tách thông tin chính thức, ý kiến và phản hồi. Hỏi về tác động cụ thể, dẫn nguồn gốc.";
  } else if(["film","entertainment","celebrity"].includes(topic)){
    note="6 Page giải trí · 212 bài. Thử ký ức về vai diễn hoặc cảnh công khai, không suy diễn đời tư hay ép gõ YES.";
  }
  // US-English production: use a trial market, never claim measured audience location.
  if (!zone) {
    if (/Los Angeles|San Francisco|Seattle|Las Vegas|Portland|Pacific Time/i.test(identity)) zone = "America/Los_Angeles";
    else if (/Denver|Salt Lake City|Mountain Time/i.test(identity)) zone = "America/Denver";
    else if (topic === "country" || /Chicago|Dallas|Nashville|Houston|Central Time/i.test(identity)) zone = "America/Chicago";
    else zone = "America/New_York";
  }
  return {note,zone,overrides};
}
