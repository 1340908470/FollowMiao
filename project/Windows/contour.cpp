// Windows acceleration for the two hot loops in Source/cat.js::envelope.
// Pose, overlap sampling and the final pen path remain shared. See the native
// pixel comparison against the unaccelerated renderer in tests.cpp.
#include <quickjs.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <vector>

namespace miao {
namespace {
constexpr int N=320;
struct Point { double x,y; };

bool numbers(JSContext *ctx, JSValueConst array, double *out, int n) {
    for (int i=0;i<n;++i) {
        auto element=JS_GetPropertyUint32(ctx,array,i);
        bool ok=JS_IsNumber(element) && !JS_ToFloat64(ctx,out+i,element) &&
                std::isfinite(out[i]) && std::abs(out[i])<1e6;
        JS_FreeValue(ctx,element);
        if (!ok) return false;
    }
    return true;
}
JSValue raster(JSContext *ctx,JSValueConst,int argc,JSValueConst *args) {
    double m[6];
    int64_t count;
    if (argc!=3 || !numbers(ctx,args[1],m,6) || JS_GetLength(ctx,args[2],&count) ||
        count<2 || count>16384 || count%2) return JS_ThrowTypeError(ctx,"Bad contour polygon");
    std::vector<double> data(static_cast<size_t>(count));
    if (!numbers(ctx,args[2],data.data(),int(count))) return JS_ThrowTypeError(ctx,"Bad contour point");
    size_t len=0;
    auto mask=JS_GetArrayBuffer(ctx,&len,args[0]);
    if (!mask || len!=N*N) return JS_ThrowTypeError(ctx,"Bad contour buffer");
    auto transform=[&](int i){
        return Point{m[0]*data[i]+m[2]*data[i+1]+m[4],m[1]*data[i]+m[3]*data[i+1]+m[5]};
    };
    auto boundary=[](double v){return int(std::clamp(std::ceil(v-.5),1.,double(N-1)));};
    // Retain row capacities across shapes; the engine lives on one thread.
    thread_local std::array<std::vector<int>,N> rows;
    int first=N*N,lo=N,hi=0;
    auto p=transform(0);
    for (int i=2;i<=count;i+=2) {
        const auto q=transform(i==count?0:i);
        const int start=boundary(std::min(p.y,q.y)), end=boundary(std::max(p.y,q.y));
        lo=std::min(lo,start);
        hi=std::max(hi,end);
        for (int r=start;r<end;++r) {
            const double x=p.x+(r+.5-p.y)*(q.x-p.x)/(q.y-p.y);
            rows[r].push_back(int(std::clamp(std::floor(x+.5),1.,double(N-1))));
        }
        p=q;
    }
    for (int i=lo;i<hi;++i) {
        auto &row=rows[i];
        std::sort(row.begin(),row.end());
        for (size_t j=0;j+1<row.size();j+=2) {
            int index=i*N+row[j];
            int last=i*N+row[j+1];
            if (last>index) {
                first=std::min(first,index);
                std::fill(mask+index,mask+last,uint8_t(1));
            }
        }
        row.clear();
    }
    return JS_NewInt32(ctx,first);
}

using Points=std::vector<Point>;
Points blur(const Points &in,int k) {
    const int n=int(in.size());
    Point sum{};
    for (int j=-k;j<=k;++j) {
        auto p=in[(j+n)%n];
        sum.x+=p.x;
        sum.y+=p.y;
    }
    Points out;
    out.reserve(n);
    for (int j=0;j<n;++j) {
        out.push_back({sum.x/(k*2+1),sum.y/(k*2+1)});
        auto add=in[(j+k+1)%n], sub=in[(j+n-k)%n];
        sum.x+=add.x-sub.x;
        sum.y+=add.y-sub.y;
    }
    return out;
}
JSValue trace(JSContext *ctx,JSValueConst,int argc,JSValueConst *args) {
    int first;
    size_t len=0;
    if (argc!=2 || JS_ToInt32(ctx,&first,args[1]) || first<0 || first>=N*N)
        return JS_ThrowRangeError(ctx,"Bad contour start");
    const auto mask=JS_GetArrayBuffer(ctx,&len,args[0]);
    if (!mask || len!=N*N) return JS_ThrowTypeError(ctx,"Bad contour buffer");
    const int offset[]={1,N,-1,-N}, right[]={0,-1,-1-N,-N};
    auto solid=[&](int index){ return index>=0 && index<N*N && mask[index]; };
    Points points;
    int i=first,dir=0;
    do {
        points.push_back({(i%N-N/2)*.5,(i/N-N/2)*.5});
        i+=offset[dir];
        int d=(dir+3)%4;
        if (solid(i+right[d])) dir=d;
        else if (!solid(i+right[dir])) dir=(dir+1)%4;
    } while (i!=first && points.size()<3600);
    const int n=int(points.size());
    if (n<30) return JS_NULL;
    const auto f=blur(blur(points,5),5), g=blur(blur(points,11),10);
    Points path;
    for (int j=0;j<n;j+=6) {
        const auto l=f[(j+n-11)%n], r=f[(j+11)%n];
        const double dx=g[j].x-f[j].x, dy=g[j].y-f[j].y;
        double t=std::clamp((1.8-((r.x-l.x)*dy-(r.y-l.y)*dx))/6,0.,1.);
        t=t*t*(3-2*t);
        path.push_back({f[j].x+dx*t,f[j].y+dy*t});
    }
    auto result=JS_NewArray(ctx);
    auto put=[&](JSValueConst a,int idx,double value){
        JS_SetPropertyUint32(ctx,a,idx,JS_NewFloat64(ctx,value));
    };
    put(result,0,(path.front().x+path.back().x)/2);
    put(result,1,(path.front().y+path.back().y)/2);
    for (size_t j=0;j<path.size();++j) {
        const auto p=path[j],q=path[(j+1)%path.size()];
        auto curve=JS_NewArray(ctx);
        put(curve,0,p.x); put(curve,1,p.y);
        put(curve,2,(p.x+q.x)/2); put(curve,3,(p.y+q.y)/2);
        JS_SetPropertyUint32(ctx,result,uint32_t(j+2),curve);
    }
    return result;
}
} // namespace

void registerContours(JSContext *ctx, JSValueConst global) {
    JS_SetPropertyStr(ctx,global,"rasterMask",JS_NewCFunction(ctx,raster,"rasterMask",3));
    JS_SetPropertyStr(ctx,global,"traceMask",JS_NewCFunction(ctx,trace,"traceMask",2));
}
} // namespace miao
