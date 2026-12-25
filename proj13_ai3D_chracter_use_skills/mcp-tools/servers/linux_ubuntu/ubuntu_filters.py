"""Bộ lọc GNU qua stdin. Mọi biểu thức do dự án định nghĩa sẵn."""
import shlex
from ubuntu_runner import run

FILTERS = r"""nonblank|Bỏ dòng chỉ chứa khoảng trắng|awk NF
blank_count|Đếm dòng trắng|awk '!NF{n++}END{print n+0}'
comments|Lấy dòng chú thích|grep -E '^[[:space:]]*#'
uncommented|Bỏ chú thích và dòng trắng|grep -Ev '^[[:space:]]*(#|$)'
trim|Cắt khoảng trắng đầu cuối|sed -E 's/^[[:space:]]+|[[:space:]]+$//g'
squeeze|Gộp khoảng trắng ngang|tr -s '[:blank:]' ' '
unix_eol|Đổi CRLF sang LF|sed 's/\r$//'
crlf|Chuẩn hóa CRLF|sed 's/\r*$/\r/'
expand_tabs|Chuyển tab thành cột cách|expand -t 4
unexpand|Nén khoảng trắng đầu dòng thành tab|unexpand -t 4
fold|Xuống dòng ở ranh giới từ|fold -s -w 80
paragraph|Dàn lại đoạn văn theo dòng chuẩn thư|fmt -w 72
number|Đánh số cả dòng trống|nl -ba
number_body|Đánh số riêng dòng có chữ|nl -bt
reverse_lines|Đảo thứ tự dòng|tac
reverse_chars|Đảo ký tự từng dòng|rev
line_length|Thống kê độ dài từng dòng|awk '{print NR,length($0)}'
max_width|Chiều rộng hiển thị lớn nhất|wc -L
word_count|Đếm từ|wc -w
bytes|Đếm byte thực|wc -c
newline_count|Đếm dấu xuống dòng|wc -l
paragraph_count|Đếm đoạn văn|awk 'BEGIN{RS=""} END{print NR}'
field_count|Phân bố số cột theo dòng|awk '{a[NF]++}END{for(i in a)print i,a[i]}'
ragged|Dòng có số trường lệch chuẩn|awk 'NR==1{n=NF}NF!=n{print NR,NF,$0}'
longest|Lấy dòng dài nhất|awk 'length>n{n=length;s=$0}END{print s}'
wide|Phát hiện dòng quá 80 byte|awk 'length>80{print NR,length,$0}'
number_sort|Sắp xếp số thực|sort -g
size_sort|Sắp theo kích thước dễ đọc|sort -h
version_sort|Sắp xếp phiên bản tự nhiên|sort -V
month_sort|Sắp theo tháng tiếng Anh|sort -M
dictionary_sort|Sắp xếp kiểu từ điển|sort -df
last_sort|Xếp theo cột thứ hai giảm dần|sort -k2,2nr
unique|Khử dòng trùng giữ thứ tự|awk '!seen[$0]++'
unique_fold|Khử trùng không phân biệt hoa thường|awk '!seen[tolower($0)]++'
duplicates|Báo dòng lặp đúng một lần|awk '++a[$0]==2'
adjacent_runs|Đếm nhóm lặp liên tiếp|uniq -c
frequency|Tần suất toàn dòng|awk '{a[$0]++}END{for(k in a)print a[k],k}'
word_frequency|Tần suất từng từ|awk '{for(i=1;i<=NF;i++)a[tolower($i)]++}END{for(k in a)print a[k],k}'
tokens|Tách từ mỗi dòng một mục|tr -s '[:space:]' '\n'
join_comma|Gộp dòng bằng dấu phẩy|paste -sd,
join_tab|Gộp thành hàng TSV|paste -s
join_pairs|Ghép dòng kề nhau thành cặp|paste - -
split_colon|Đổi trường dấu hai chấm thành TSV|tr ':' '\t'
align_table|Căn cột văn bản|column -t
first_last|Lấy trường đầu và cuối|awk 'NF{print $1,$NF}'
drop_header|Loại bản ghi tiêu đề|tail -n +2
drop_footer|Loại bản ghi kết thúc|head -n -1
odd_rows|Lấy dòng lẻ|awk 'NR%2'
even_rows|Lấy dòng chẵn|awk '!(NR%2)'
indexed_tsv|Thêm số thứ tự cho TSV|awk '{print NR "\t" $0}'
numeric|Chỉ giữ dòng số thập phân|grep -E '^[+-]?[0-9]+([.][0-9]+)?$'
sum|Tổng cột đầu|awk '{s+=$1}END{print s+0}'
mean|Trung bình cột đầu|awk 'NF{s+=$1;n++}END{if(n)print s/n}'
span|Khoảng biến thiên cột đầu|awk 'NF{if(!n||$1+0<lo)lo=$1+0;if(!n||$1+0>hi)hi=$1+0;n++}END{if(n)print hi-lo}'
cumulative|Tổng tích lũy|awk '{s+=$1;print s}'
difference|Chênh lệch liên tiếp|awk 'NR>1{print $1-p}{p=$1}'
group_total|Cộng cột hai theo khóa cột một|awk 'NF>1{a[$1]+=$2}END{for(i in a)print i,a[i]}'
to_bytes|Đổi đơn vị IEC sang byte|numfmt --from=iec
human_bytes|Định dạng byte sang IEC|numfmt --to=iec-i --suffix=B
hex_dump|Xem dạng thập lục phân|od -An -tx1 -v
octal_dump|Hiển thị mã bát phân|od -An -to1 -v
ascii_escape|Hiển thị ký tự điều khiển|cat -vET
ascii_lower|Chuyển ASCII thành chữ thường|tr '[:upper:]' '[:lower:]'
ascii_upper|Chuyển ASCII thành chữ hoa|tr '[:lower:]' '[:upper:]'
strip_controls|Lọc ký tự điều khiển trừ xuống dòng và tab|tr -d '\000-\010\013\014\016-\037\177'
strip_ansi|Bỏ mã màu terminal|sed -E 's/\x1B\[[0-9;]*m//g'
bom|Loại BOM UTF-8 đầu văn bản|sed '1s/^\xEF\xBB\xBF//'
non_ascii|Đánh dấu dòng có byte ngoài ASCII|grep -nP '[^\x00-\x7F]'
trailing|Tìm dòng thừa khoảng trắng cuối|grep -n '[[:blank:]]$'
tabs|Phát hiện dòng có tab|awk 'index($0,"\t"){print NR}'
ini_sections|Liệt kê nhóm INI|awk 'index($0,"[")==1 && substr($0,length)=="]"{print substr($0,2,length-2)}'
ini_duplicate|Khóa INI lặp trong cùng nhóm|awk -F= 'index($0,"[")==1{s=$0} /^[[:alnum:]_-]+=/ && ++a[s,$1]==2{print s,$1}'
env_names|Tên biến gán dạng shell|sed -nE 's/^(export )?([A-Za-z_][A-Za-z0-9_]*)=.*/\2/p'
deb_fields|Tên các trường Deb822|sed -nE 's/^([A-Za-z][A-Za-z0-9-]*):.*/\1/p'
apt_sources|Kênh và thành phần nguồn APT một dòng|awk '$1=="deb" && $2!~/^\[/{print $3,$4}'
dpkg_states|Đếm trạng thái gói dpkg -l|awk '/^[a-z][a-z] /{a[$1]++}END{for(i in a)print i,a[i]}'
deb_installed|Cặp tên và phiên bản gói đã cài|awk '$1=="ii"{print $2,$3}'
dpkg_residual|Gói còn cấu hình sau khi gỡ|awk '$1=="rc"{print $2}'
apt_history|Mốc thời gian giao dịch APT|grep -E '^(Start-Date|End-Date):'
fstab|Điểm gắn và loại hệ tệp trong fstab|awk 'NF>=4 && $1!~/^#/{print $2,$3}'
mount_options|Kiểm kê các tùy chọn gắn đĩa|awk 'NF>=4 && $1!~/^#/{n=split($4,a,",");for(i=1;i<=n;i++)if(!seen[a[i]]++)print a[i]}'
disk_threshold|Phát hiện phân vùng dùng từ 90 phần trăm|awk '$5~/%$/ && $5+0>=90'
du_total|Cộng số khối từ danh sách du không chồng|awk '$1~/^[0-9]+$/{s+=$1}END{print s+0,"blocks"}'
path_depth|Số cấp thư mục mỗi đường dẫn|awk -F/ '{print NF-($1==""),$0}'
basenames|Tên cuối đường dẫn POSIX|sed -E 's:/*$::;s:^.*/::'
parents|Thư mục cha của đường dẫn tuyệt đối|sed -E 's:/[^/]+/?$::;s:^$:/:'
suffix_hist|Thống kê phần mở rộng tệp|awk -F. 'NF>1 && $NF!~/\//{a[tolower($NF)]++}END{for(i in a)print i,a[i]}'
hidden_paths|Tệp và thư mục ẩn|grep -E '(^|/)\.[^./]'
absolute_paths|Tách đường dẫn tuyệt đối|grep '^/'
relative_parent|Phát hiện thành phần thư mục cha|grep -E '(^|/)\.\.(/|$)'
make_targets|Tên đích Makefile đơn|sed -nE 's/^([A-Za-z0-9_.-]+):.*/\1/p'
failed_units|Đơn vị có trạng thái failed|awk '$3=="failed" || $4=="failed"{print $0}'
journal_priorities|Đếm mức ưu tiên journal dạng export|awk -F= '$1=="PRIORITY"{a[$2]++}END{for(i in a)print i,a[i]}'
kernel_timestamps|Mốc giây từ đầu dòng dmesg|sed -nE 's/^\[ *([0-9.]+)\].*/\1/p'
cron_jobs|Tách lịch cron năm trường|awk 'NF>=6 && $1!~/^#/{print $1,$2,$3,$4,$5}'
service_sections|Chỉ lấy phần Service của unit|awk '/^[[]/ { on=($0~/^[[]Service[]]$/); next } on'
markdown_headers|Đề mục Markdown ATX|grep -E '^#{1,6} '
todo|Ghi chú công việc trong mã|grep -nE '(TODO|FIXME|XXX):'
conflicts|Vị trí dấu xung đột Git|grep -nE '^(<<<<<<< |=======|>>>>>>> )'
patch_files|Tên tệp đích trong bản vá Git|sed -n 's:^+++ b/::p'"""


def register_ubuntu_filters(mcp):
    def bind(key: str, label: str, command: str):
        parts = shlex.split(command)

        @mcp.tool(name="ubu_text_" + key, description=f"GNU Linux · {label} · nhận văn bản qua stdin.")
        def transform(text: str, target: str = "local") -> dict:
            if len(text.encode("utf-8")) > 256_000:
                raise ValueError("Tối đa 256 KB văn bản")
            result = run(parts, target, text)
            if parts[0] == "grep" and result.get("returncode") in (0, 1):
                result["matched"] = result["returncode"] == 0
            return result

    for line in FILTERS.splitlines():
        bind(*line.split("|", 2))

