var should = require("should");
var helper = require("node-red-node-test-helper");
var node   = require("../prediction_timer.js");
var predConfig = require("../prediction_config.js");
require("./prediction_config_spec.js");

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

describe( 'predictionTimer Node', function () {
  "use strict";

  beforeEach(function (done) {
      helper.startServer(done);
  });

  afterEach(function(done) {
      helper.unload().then(function() {
          helper.stopServer(done);
      });
  });

  it('should be loaded', function (done) {
    let flow = [{ id: "n1", type: "predictionTimer", name: "test", z:"flow" }];
    helper.load(node, flow, async function () {
      let n1 = helper.getNode("n1");
      try {
        n1.should.have.a.property('name', 'test');
        n1.should.have.a.property('predConfig', null);
        await delay(400);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        done();
      }
      catch(err) {
        done(err);
      }
    });
  });

  it('should run cyclically', function (done) {
    let flow = [{ id: 'flow', type: 'tab' },
                { id: "n1", type: "predictionTimer", predConfig: "nc", cyclicTime: "0.1", name: "test", wires: [["n2"]], z:"flow" },
                { id: "n2", type: "helper" },
                { id: "nc", type: "predictionConfig", name: "TestGroup", z: "flow" }];
    helper.load([node,predConfig], flow, async function () {
      let n1 = helper.getNode("n1");
      let n2 = helper.getNode("n2");
      let c = 0;
      n2.on("input", function (msg) {
        console.log(msg);
        c++;
        done("too many outputs");
      });
      try {
        n1.should.have.a.property('name', 'test');
        n1.should.have.a.property('predConfig').which.is.an.Object();
        n1.should.have.a.property('cyclicTime',100);
        await delay(1000);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        done();
      }
      catch(err) {
        done(err);
      }
    });
  });

  it('should output cyclical', function (done) {
    let flow = [{ id: 'flow', type: 'tab' },
                { id: "n1", type: "predictionTimer", predConfig: "nc", cyclicTime: "0.1", name: "test", wires: [["n2"]], z:"flow" },
                { id: "n2", type: "helper" },
                { id: "nc", type: "predictionConfig", name: "TestGroup", z: "flow" }];
    helper.load([node,predConfig], flow, async function () {
      let n1 = helper.getNode("n1");
      let n2 = helper.getNode("n2");
      let c = 0;
      n2.on("input", function (msg) {
        //console.log(msg);
        c++;
        msg.should.have.property('topic','cyclic');
        msg.should.not.have.property('payload');
      });
      try {
        n1.should.have.a.property('name', 'test');
        n1.should.have.a.property('predConfig').which.is.an.Object();
        n1.should.have.a.property('cyclicTime',100);
        await delay(350);
        n1.data.time--;
        await delay(500);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(1);
        done();
      }
      catch(err) {
        done(err);
      }
    });
  });

  it('should output newDay', function (done) {
    let flow = [{ id: 'flow', type: 'tab' },
                { id: "n1", type: "predictionTimer", predConfig: "nc", cyclicTime: "0.1", name: "test", wires: [["n2"]], z:"flow" },
                { id: "n2", type: "helper" },
                { id: "nc", type: "predictionConfig", name: "TestGroup", z: "flow" }];
    helper.load([node,predConfig], flow, async function () {
      let n1 = helper.getNode("n1");
      let n2 = helper.getNode("n2");
      let c = 0;
      n2.on("input", function (msg) {
        //console.log(msg);
        c++;
        msg.should.have.property('topic',c==1?'cyclic':'newDay');
        msg.should.not.have.property('payload');
      });
      try {
        n1.should.have.a.property('name', 'test');
        n1.should.have.a.property('predConfig').which.is.an.Object();
        n1.should.have.a.property('cyclicTime',100);
        await delay(350);
        n1.data.day--;
        n1.data.time = 0;
        await delay(500);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(2);
        done();
      }
      catch(err) {
        done(err);
      }
    });
  });

});
