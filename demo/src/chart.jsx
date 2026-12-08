import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { LineChart, BarChart, ScatterChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent, DataZoomComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([LineChart, BarChart, ScatterChart, GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, CanvasRenderer]);

export default function Chart({ result, kind = 'nav', dark, buy, sell, t }) {
    const node = useRef(null);
    const instance = useRef(null);
    useEffect(() => {
        const chart = echarts.init(node.current);
        instance.current = chart;
        const observer = new ResizeObserver(() => chart.resize());
        observer.observe(node.current);
        return () => { observer.disconnect(); chart.dispose(); };
    }, []);
    useEffect(() => {
        const series = kind === 'nav' ? [
            { name: t('result.series.strategyNav'), type: 'line', data: result.equity, symbol: 'none', itemStyle: { color: '#5470c6' }, lineStyle: { width: 1.5 } },
            { name: t('result.series.benchmark'), type: 'line', data: result.benchmark, symbol: 'none', itemStyle: { color: '#999' }, lineStyle: { width: 1, type: 'dashed' } },
            ...['buy', 'sell'].filter(side => side === 'buy' ? buy : sell).map(side => ({
                name: t(`result.series.${side}`), type: 'scatter', symbol: side === 'buy' ? 'triangle' : 'diamond', symbolSize: 6,
                itemStyle: { color: side === 'buy' ? '#ef5350' : '#26a69a' },
                data: result.changes.filter(change => change.side === side).map(change => [change.index, result.equity[change.index]])
            }))
        ] : kind === 'drawdown' ? [{ type: 'line', data: result.drawdown, symbol: 'none', lineStyle: { width: 1.5, color: '#ef5350' }, areaStyle: { color: '#ef5350', opacity: .1 } }] : [{ type: 'bar', data: result.pnl, itemStyle: { color: params => params.value >= 0 ? '#ef5350' : '#26a69a' } }];
        instance.current.setOption({
            animation: !matchMedia('(prefers-reduced-motion: reduce)').matches,
            backgroundColor: 'transparent', textStyle: { color: dark ? '#aaa' : '#666', fontSize: 12 },
            tooltip: { trigger: 'axis' }, legend: { show: kind === 'nav', top: 0, textStyle: { color: dark ? '#aaa' : '#666', fontSize: 11 } },
            grid: { left: 42, right: 15, top: kind === 'nav' ? 30 : 12, bottom: 40 },
            xAxis: { type: 'category', data: result.dates, axisLabel: { hideOverlap: true }, axisLine: { lineStyle: { color: dark ? '#444' : '#ddd' } } },
            yAxis: { type: 'value', scale: true, ...(kind === 'drawdown' ? { axisLabel: { formatter: value => `${value.toFixed(0)}%` } } : {}), splitLine: { lineStyle: { color: dark ? '#292929' : '#f0f0f0' } } },
            dataZoom: [{ type: 'slider', height: 16, bottom: 0, borderColor: 'transparent', backgroundColor: 'transparent', textStyle: { fontSize: 10 } }], series
        }, true);
    }, [result, kind, dark, buy, sell, t]);
    return <div ref={node} className="result-chart" />;
}
