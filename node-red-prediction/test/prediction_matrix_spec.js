var should = require("should");
var Context= require("/usr/lib/node_modules/node-red/node_modules/@node-red/runtime/lib/nodes/context/");
var helper = require("node-red-node-test-helper");
var node   = require("../prediction_matrix.js");
var predConfig = require("../prediction_config.js");
require("./prediction_config_spec.js");

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

describe( 'predictionMatrix Node', function () {
  "use strict";

  beforeEach(function (done) {
      helper.startServer(done);
  });

  function initContext(done) {
    Context.init({
      contextStorage: {
        memoryOnly: {
          module: "memory"
        },
        storeInFile: {
          module: "memory"
        }
      }
    });
    Context.load().then(function () {
      done();
    });
  }

  afterEach(function(done) {
      helper.unload().then(function() {
          return Context.clean({allNodes: {}});
      }).then(function () {
          return Context.close();
      }).then(function () {
          helper.stopServer(done);
      });
  });

  it('should be loaded', function (done) {
    let flow = [{ id: "n1", type: "predictionMatrix", name: "test", z:"flow" }];
    helper.load(node, flow, async function () {
      let n1 = helper.getNode("n1");
      try {
        n1.should.have.a.property('name', 'test');
        n1.should.have.a.property('predConfig', null);
        n1.should.have.a.property('valueDefault', 90);
        n1.should.have.a.property('valueTrigger', 40);
        n1.should.have.a.property('valueThreshold', 140);
        n1.should.have.a.property('dayFactor', 0.98);
        n1.should.have.a.property('blockingTime', 60_000);
        n1.should.have.a.property('contextStore', "none");
        await delay(400);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        n1.should.have.a.property('data', {mode:null,triggered:false,extBlock:false,matrices:{}} );
        should.not.exist( n1.context().get("data") );
        done();
      }
      catch(err) {
        done(err);
      }
    });
  });

  function checkData(n1,mode,valueDay,valueDayTime,blocked=false,triggered=false)
  {
    const now     = Temporal.Now.zonedDateTimeISO();
    const nowDay  = now.dayOfWeek - 1;
    const nowTime = Math.floor( n1.predConfig.hourParts * ( now.hour + now.minute / 60 ) );

    n1.should.have.a.property('data');
    n1.data.should.have.a.property('mode',mode);
    n1.data.should.have.a.property('triggered',triggered);
    n1.data.should.have.a.property('extBlock').which.is.Boolean();
    n1.data.should.have.a.property('matrices').which.is.an.Object();

    if( blocked )
    {
        n1.should.have.a.property('timBlocking').which.is.an.Object();
    }
    else
    {
        n1.should.have.a.property('timBlocking',null);
    }

    if( mode == null )
    {
        mode = "work";
    }

    n1.data.matrices.should.have.a.property(mode).which.is.an.Array();
    for( const d in n1.data.matrices[mode] )
    {
      const day = n1.data.matrices[mode][d];
      day.should.be.an.Array();
      day.should.have.length( 24*n1.predConfig.hourParts );
      for( const t in day )
      {
        const time = day[t];
        time.should.match( d==nowDay ? ( t==nowTime ? valueDayTime : valueDay ) : n1.valueDefault );
      }
    }
  }

  it('should process cyclics and reset', function (done) {
    let flow = [{ id: 'flow', type: 'tab' },
                { id: "n1", type: "predictionMatrix", predConfig: "nc", name: "test", wires: [["n2"]], z:"flow" },
                { id: "n2", type: "helper" },
                { id: "nc", type: "predictionConfig", name: "TestGroup", z: "flow" }];
    helper.load([node,predConfig], flow, async function () {
      let n1 = helper.getNode("n1");
      let n2 = helper.getNode("n2");
      let nc = helper.getNode("nc");
      let c = 0;
      n2.on("input", function (msg) {
        console.log(msg);
        c++;
        done("too many outputs");
      });
      try {
        n1.should.have.a.property('name', 'test');
        n1.should.have.a.property('predConfig').which.is.an.Object();
        n1.should.have.a.property('valueDefault', 90);
        n1.should.have.a.property('valueTrigger', 40);
        n1.should.have.a.property('valueThreshold', 140);
        n1.should.have.a.property('dayFactor', 0.98);
        n1.should.have.a.property('blockingTime', 60_000);
        n1.should.have.a.property('contextStore', "none");
        await delay(400);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        n1.receive({ topic: "cyclic", payload: "work" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',90,90);
        n1.receive({ topic: "cyclic" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',90,90);
        n1.receive({ topic: "newDay" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',88,88);
        n1.receive({ topic: "init" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',88,88);
        n1.receive({ topic: "reset" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        n1.should.have.a.property('data', {mode:null,triggered:false,extBlock:false,matrices:{}});
        should.not.exist( n1.context().get("data") );
        done();
      }
      catch(err) {
        done(err);
      }
    });
  });

  it('should process invalid input', function (done) {
    let flow = [{ id: 'flow', type: 'tab' },
                { id: "n1", type: "predictionMatrix", predConfig: "nc", name: "test", wires: [["n2"]], z:"flow" },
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
        n1.should.have.a.property('valueDefault', 90);
        n1.should.have.a.property('valueTrigger', 40);
        n1.should.have.a.property('valueThreshold', 140);
        n1.should.have.a.property('dayFactor', 0.98);
        n1.should.have.a.property('blockingTime', 60_000);
        n1.should.have.a.property('contextStore', "none");
        await delay(400);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        n1.receive({ topic: "foobar" });
        await delay(50);
        n1.receive({ topic: "cyclic" });
        await delay(50);
        n1.receive({ topic: "cyclic", payload:{} });
        await delay(50);
        n1.receive({ topic: "cyclic", payload:3.141592 });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        n1.should.have.a.property('data', {mode:null,triggered:false,extBlock:false,matrices:{}});
        n1.receive({ topic: "foobar", payload:"test" });
        await delay(50);
        n1.receive({ topic: "cyclic" });
        await delay(50);
        n1.receive({ topic: "cyclic", payload:{} });
        await delay(50);
        n1.receive({ topic: "cyclic", payload:3.141592 });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(1);
        c.should.match(0);
        checkData(n1,'test',90,90);
        should.not.exist( n1.context().get("data") );
        done();
      }
      catch(err) {
        done(err);
      }
    });
  });

  it('should process triggers', function (done) {
    let flow = [{ id: 'flow', type: 'tab' },
                { id: "n1", type: "predictionMatrix", blockingTime: "0", dayFactor:'0.8', predConfig: "nc", name: "test", wires: [["n2"]], z:"flow" },
                { id: "n2", type: "helper" },
                { id: "nc", type: "predictionConfig", name: "TestGroup", z: "flow" }];
    helper.load([node,predConfig], flow, async function () {
      let n1 = helper.getNode("n1");
      let n2 = helper.getNode("n2");
      let c = 0;
      n2.on("input", function (msg) {
        console.log(msg);
        c++;
        try {
          msg.should.have.property('topic','work');
          msg.should.have.property('payload',true);
        }
        catch(err) {
          done(err);
        }
      });
      try {
        n1.should.have.a.property('name', 'test');
        n1.should.have.a.property('predConfig').which.is.an.Object();
        n1.should.have.a.property('valueDefault', 90);
        n1.should.have.a.property('valueTrigger', 40);
        n1.should.have.a.property('valueThreshold', 140);
        n1.should.have.a.property('dayFactor', 0.8);
        n1.should.have.a.property('blockingTime', 0);
        n1.should.have.a.property('contextStore', "none");
        await delay(400);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        n1.receive({ topic: "setMode", payload: "work" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',90,90);
        n1.receive({ topic: "trigger" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',90,130,false,true);
        n1.receive({ topic: "cyclic" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',90,130);
        n1.receive({ topic: "trigger" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',90,170,false,true);
        n1.receive({ topic: "cyclic" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(1);
        checkData(n1,'work',90,170);
        n1.receive({ topic: "trigger" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(1);
        checkData(n1,'work',90,210,false,true);
        n1.receive({ topic: "newDay" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(1);
        checkData(n1,'work',72,168,false,true);
        n1.receive({ topic: "cyclic" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(2);
        checkData(n1,'work',72,168);
        should.not.exist( n1.context().get("data") );
        done();
      }
      catch(err) {
        done(err);
      }
    });
  });

  it('should support null mode', function (done) {
    let flow = [{ id: 'flow', type: 'tab' },
                { id: "n1", type: "predictionMatrix", blockingTime: "0", dayFactor:'0.8', predConfig: "nc", name: "test", wires: [["n2"]], z:"flow" },
                { id: "n2", type: "helper" },
                { id: "nc", type: "predictionConfig", name: "TestGroup", z: "flow" }];
    helper.load([node,predConfig], flow, async function () {
      let n1 = helper.getNode("n1");
      let n2 = helper.getNode("n2");
      let c = 0;
      n2.on("input", function (msg) {
        console.log(msg);
        c++;
        try {
          msg.should.have.property('topic','work');
          msg.should.have.property('payload',true);
        }
        catch(err) {
          done(err);
        }
      });
      try {
        n1.should.have.a.property('name', 'test');
        n1.should.have.a.property('predConfig').which.is.an.Object();
        n1.should.have.a.property('valueDefault', 90);
        n1.should.have.a.property('valueTrigger', 40);
        n1.should.have.a.property('valueThreshold', 140);
        n1.should.have.a.property('dayFactor', 0.8);
        n1.should.have.a.property('blockingTime', 0);
        n1.should.have.a.property('contextStore', "none");
        await delay(400);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        n1.receive({ topic: "setMode", payload: "work" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',90,90);
        n1.receive({ topic: "trigger", payload: true });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',90,130,false,true);
        n1.receive({ topic: "cyclic" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',90,130);
        n1.receive({ topic: "setMode", payload: null });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,null,90,130);
        n1.receive({ topic: "trigger", payload: true });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,null,90,130);
        n1.receive({ topic: "cyclic" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,null,90,130);
        n1.receive({ topic: "newDay" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,null,90,130);
        n1.receive({ topic: "cyclic" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,null,90,130);
        should.not.exist( n1.context().get("data") );
        done();
      }
      catch(err) {
        done(err);
      }
    });
  });

  it('should have blocking', function (done) {
    this.timeout( 5000 );
    let flow = [{ id: 'flow', type: 'tab' },
                { id: "n1", type: "predictionMatrix", valueDefault: "120", blockingTime: "1", dayFactor:'0.8', predConfig: "nc", name: "test", wires: [["n2"]], z:"flow" },
                { id: "n2", type: "helper" },
                { id: "nc", type: "predictionConfig", name: "TestGroup", z: "flow" }];
    helper.load([node,predConfig], flow, async function () {
      let n1 = helper.getNode("n1");
      let n2 = helper.getNode("n2");
      let c = 0;
      n2.on("input", function (msg) {
        console.log(msg);
        c++;
        try {
          msg.should.have.property('topic','work');
          msg.should.have.property('payload',true);
        }
        catch(err) {
          done(err);
        }
      });
      try {
        n1.should.have.a.property('name', 'test');
        n1.should.have.a.property('predConfig').which.is.an.Object();
        n1.should.have.a.property('valueDefault', 120);
        n1.should.have.a.property('valueTrigger', 40);
        n1.should.have.a.property('valueThreshold', 140);
        n1.should.have.a.property('dayFactor', 0.8);
        n1.should.have.a.property('blockingTime', 1000);
        n1.should.have.a.property('contextStore', "none");
        await delay(400);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        n1.receive({ topic: "setMode", payload: "work" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',120,120);
        n1.receive({ topic: "trigger" });
        n1.receive({ topic: "trigger" });
        n1.receive({ topic: "trigger" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',120,160,true,true);
        n1.receive({ topic: "cyclic" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',120,160,true,false);
        await delay(1200);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',120,160,false);
        n1.receive({ topic: "cyclic" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(1);
        checkData(n1,'work',120,160,true);
        await delay(1200);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(1);
        checkData(n1,'work',120,160,false);
        n1.receive({ topic: "newDay" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(1);
        checkData(n1,'work',96,128);
        should.not.exist( n1.context().get("data") );
        done();
      }
      catch(err) {
        done(err);
      }
    });
  });

  it('should support external blocking', function (done) {
    let flow = [{ id: 'flow', type: 'tab' },
                { id: "n1", type: "predictionMatrix", blockingTime: "0", dayFactor:'0.8', predConfig: "nc", name: "test", wires: [["n2"]], z:"flow" },
                { id: "n2", type: "helper" },
                { id: "nc", type: "predictionConfig", name: "TestGroup", z: "flow" }];
    helper.load([node,predConfig], flow, async function () {
      let n1 = helper.getNode("n1");
      let n2 = helper.getNode("n2");
      let c = 0;
      n2.on("input", function (msg) {
        console.log(msg);
        c++;
        try {
          msg.should.have.property('topic','work');
          msg.should.have.property('payload',true);
        }
        catch(err) {
          done(err);
        }
      });
      try {
        n1.should.have.a.property('name', 'test');
        n1.should.have.a.property('predConfig').which.is.an.Object();
        n1.should.have.a.property('valueDefault', 90);
        n1.should.have.a.property('valueTrigger', 40);
        n1.should.have.a.property('valueThreshold', 140);
        n1.should.have.a.property('dayFactor', 0.8);
        n1.should.have.a.property('blockingTime', 0);
        n1.should.have.a.property('contextStore', "none");
        await delay(400);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        n1.receive({ topic: "setMode", payload: "work" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',90,90);
        n1.receive({ topic: "block", payload: true });
        n1.receive({ topic: "trigger" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',90,90);
        n1.receive({ topic: "cyclic" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',90,90);
        n1.receive({ topic: "block", payload: false });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',90,90);
        n1.receive({ topic: "trigger" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',90,130,false,true);
        n1.receive({ topic: "cyclic" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',90,130);
        n1.receive({ topic: "newDay" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',72,104);
        n1.receive({ topic: "cyclic" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',72,104);
        should.not.exist( n1.context().get("data") );
        done();
      }
      catch(err) {
        done(err);
      }
    });
  });

  it('should store data in memory context', function (done) {
    let flow = [{ id: 'flow', type: 'tab' },
                { id: "n1", type: "predictionMatrix", valueDefault:'60', contextStore:"memoryOnly", predConfig: "nc", name: "test", wires: [["n2"]], z:"flow" },
                { id: "n2", type: "helper" },
                { id: "nc", type: "predictionConfig", name: "TestGroup", z: "flow" }];
    helper.load([node,predConfig], flow, function () {
     initContext(async function () {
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
        n1.should.have.a.property('valueDefault', 60);
        n1.should.have.a.property('valueTrigger', 40);
        n1.should.have.a.property('valueThreshold', 140);
        n1.should.have.a.property('dayFactor', 0.98);
        n1.should.have.a.property('contextStore', "memoryOnly");
        await delay(400);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        should.not.exist( n1.context().get("data") );
        n1.receive({ topic: "setMode", payload: "work" });
        await delay(50);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        checkData(n1,'work',60,60);
        should.exist( n1.context().get("data") );
        await helper._redNodes.stopFlows();
        await helper._redNodes.startFlows();
        n1 = helper.getNode("n1");
        n2 = helper.getNode("n2");
        n2.on("input", function (msg) {
          console.log(msg);
          c++;
          done("too many outputs");
        });
        n1.should.have.a.property('name', 'test');
        n1.should.have.a.property('predConfig').which.is.an.Object();
        n1.should.have.a.property('valueDefault', 60);
        n1.should.have.a.property('valueTrigger', 40);
        n1.should.have.a.property('valueThreshold', 140);
        n1.should.have.a.property('dayFactor', 0.98);
        n1.should.have.a.property('contextStore', "memoryOnly");
        await delay(400);
        n1.warn.should.have.callCount(0);
        n1.error.should.have.callCount(0);
        c.should.match(0);
        should.exist( n1.context().get("data") );
        checkData(n1,'work',60,60);
        done();
      }
      catch(err) {
        done(err);
      }
    });
   });
  });

});
