import { track, paint } from './tracking';

test('waits for inference, skips repeated frames and ignores late results', async () => {
  let next, finish, result;
  const video = {
    readyState: 4,
    requestVideoFrameCallback: jest.fn(fn => { next = fn; return 42; }),
    cancelVideoFrameCallback: jest.fn(),
  };
  const model = {
    onResults: fn => { result = fn; },
    send: jest.fn(() => new Promise(resolve => { finish = resolve; })),
    close: jest.fn(),
  };
  const draw = jest.fn();
  const stop = track(video, model, draw, error => { throw error; });
  const first = next(0, {mediaTime: 1});
  expect(video.requestVideoFrameCallback).toHaveBeenCalledTimes(1);
  result({});
  finish();
  await first;
  await next(0, {mediaTime: 1});
  expect(model.send).toHaveBeenCalledTimes(1);
  const last = next(0, {mediaTime: 2});
  stop();
  expect(video.cancelVideoFrameCallback).toHaveBeenCalledWith(42);
  result({});
  expect(draw).toHaveBeenCalledTimes(1);
  expect(model.close).not.toHaveBeenCalled();
  finish();
  await last;
  await Promise.resolve();
  expect(model.close).toHaveBeenCalledTimes(1);
  expect(video.requestVideoFrameCallback).toHaveBeenCalledTimes(3);
});

test('batches edges per layer and clears stale landmarks', () => {
  const ctx = {canvas: {width:640, height:480}, clearRect:jest.fn(),
    beginPath:jest.fn(), moveTo:jest.fn(), lineTo:jest.fn(), stroke:jest.fn()};
  const points = [{x:0.5,y:0.5},{x:1,y:1}];
  const layer = [[[0,1],[1,0]], 'white', 1];
  paint(ctx, [points,points,points], [layer,layer]);
  expect(ctx.stroke).toHaveBeenCalledTimes(6);
  expect(ctx.moveTo).toHaveBeenCalledWith(320,240);
  paint(ctx, [], [layer]);
  expect(ctx.clearRect).toHaveBeenCalledTimes(2);
});
